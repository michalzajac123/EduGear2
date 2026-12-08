import { readDb, writeDb } from '../utils/db.js';

const CLOSED_RESERVATION_STATUSES = ['rejected', 'cancelled', 'returned'];

const canModifyReservation = (reservation, user) =>
  reservation.userId === user.id || user.role === 'caretaker';

const findReservationConflict = (
  reservations,
  equipmentId,
  startDate,
  endDate,
  excludeReservationId = null
) => {
  return reservations.find((r) => {
    if (excludeReservationId && r.id === excludeReservationId) return false;
    if (r.equipmentId !== equipmentId) return false;
    if (CLOSED_RESERVATION_STATUSES.includes(r.status)) return false;

    // Overlap condition: startA <= endB and endA >= startB
    return startDate <= r.endDate && endDate >= r.startDate;
  });
};

export const getReservations = (req, res) => {
  try {
    const db = readDb();
    const user = req.user;

    // Security: Students only see their own reservations, Caretakers see all
    let reservations = db.reservations;
    if (user.role !== 'caretaker') {
      reservations = reservations.filter(r => r.userId === user.id);
    }

    // Sort by createdAt descending
    reservations.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({
      success: true,
      count: reservations.length,
      data: reservations
    });
  } catch (error) {
    console.error('getReservations error:', error);
    res.status(500).json({
      success: false,
      message: 'Błąd podczas pobierania rezerwacji.'
    });
  }
};

export const createReservation = (req, res) => {
  try {
    const { equipmentId, startDate, endDate, purpose } = req.body;
    const user = req.user;
    const db = readDb();

    // Verify equipment exists
    const equipment = db.equipment.find(e => e.id === equipmentId);
    if (!equipment) {
      return res.status(404).json({
        success: false,
        message: 'Wybrany sprzęt nie istnieje.'
      });
    }

    if (equipment.status === 'maintenance') {
      return res.status(400).json({
        success: false,
        message: 'Sprzęt znajduje się obecnie w serwisie/konserwacji i nie może zostać zarezerwowany.'
      });
    }

    // Conflict detection: check overlapping approved or pending reservations for this equipment
    const conflictingReservation = findReservationConflict(
      db.reservations,
      equipmentId,
      startDate,
      endDate
    );

    if (conflictingReservation) {
      return res.status(409).json({
        success: false,
        message: `Konflikt terminów: Sprzęt jest już zarezerwowany w terminie ${conflictingReservation.startDate} – ${conflictingReservation.endDate}.`
      });
    }

    const newReservation = {
      id: `res-${Date.now()}`,
      equipmentId: equipment.id,
      equipmentName: equipment.name,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      startDate,
      endDate,
      purpose,
      status: 'pending',
      caretakerNotes: '',
      comments: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    db.reservations.push(newReservation);
    writeDb(db);

    res.status(201).json({
      success: true,
      message: 'Rezerwacja została pomyślnie złożona i oczekuje na zatwierdzenie przez opiekuna pracowni.',
      data: newReservation
    });
  } catch (error) {
    console.error('createReservation error:', error);
    res.status(500).json({
      success: false,
      message: 'Wystąpił błąd podczas tworzenia rezerwacji.'
    });
  }
};

export const cancelReservation = (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;
    const db = readDb();

    const reservation = db.reservations.find(r => r.id === id);
    if (!reservation) {
      return res.status(404).json({
        success: false,
        message: 'Rezerwacja o podanym ID nie została odnaleziona.'
      });
    }

    // Security check: Only the reservation owner or a caretaker can cancel it!
    if (!canModifyReservation(reservation, user)) {
      return res.status(403).json({
        success: false,
        message: 'Odmowa dostępu: Brak uprawnień do anulowania rezerwacji innego użytkownika.'
      });
    }

    if (reservation.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Ta rezerwacja jest już anulowana.'
      });
    }

    if (reservation.status === 'returned') {
      return res.status(400).json({
        success: false,
        message: 'Nie można anulować zakończonej i zwróconej rezerwacji.'
      });
    }

    reservation.status = 'cancelled';
    reservation.updatedAt = new Date().toISOString();
    writeDb(db);

    res.json({
      success: true,
      message: 'Rezerwacja została pomyślnie anulowana.',
      data: reservation
    });
  } catch (error) {
    console.error('cancelReservation error:', error);
    res.status(500).json({
      success: false,
      message: 'Błąd podczas anulowania rezerwacji.'
    });
  }
};

export const updateReservationStatus = (req, res) => {
  try {
    const { id } = req.params;
    const { status, caretakerNotes } = req.body;
    const db = readDb();

    const allowedStatuses = ['pending', 'approved', 'rejected', 'returned', 'cancelled'];
    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Nieprawidłowy status. Dozwolone: ${allowedStatuses.join(', ')}`
      });
    }

    const reservation = db.reservations.find(r => r.id === id);
    if (!reservation) {
      return res.status(404).json({
        success: false,
        message: 'Rezerwacja nie została odnaleziona.'
      });
    }

    reservation.status = status;
    if (caretakerNotes !== undefined) {
      reservation.caretakerNotes = typeof caretakerNotes === 'string' ? caretakerNotes.trim() : '';
    }
    reservation.updatedAt = new Date().toISOString();

    writeDb(db);

    res.json({
      success: true,
      message: `Status rezerwacji został zmieniony na: ${status}.`,
      data: reservation
    });
  } catch (error) {
    console.error('updateReservationStatus error:', error);
    res.status(500).json({
      success: false,
      message: 'Błąd podczas aktualizacji statusu rezerwacji.'
    });
  }
};

export const rescheduleReservation = (req, res) => {
  try {
    const { id } = req.params;
    const { startDate, endDate, purpose } = req.body;
    const user = req.user;
    const db = readDb();

    const reservation = db.reservations.find(r => r.id === id);
    if (!reservation) {
      return res.status(404).json({
        success: false,
        message: 'Rezerwacja o podanym ID nie została odnaleziona.'
      });
    }

    // Security check: Only the reservation owner or a caretaker can reschedule it
    if (!canModifyReservation(reservation, user)) {
      return res.status(403).json({
        success: false,
        message: 'Odmowa dostępu: Brak uprawnień do zmiany terminu rezerwacji innego użytkownika.'
      });
    }

    if (CLOSED_RESERVATION_STATUSES.includes(reservation.status)) {
      return res.status(400).json({
        success: false,
        message: 'Nie można zmienić terminu anulowanej, odrzuconej lub zakończonej rezerwacji.'
      });
    }

    const equipment = db.equipment.find(e => e.id === reservation.equipmentId);
    if (equipment && equipment.status === 'maintenance') {
      return res.status(400).json({
        success: false,
        message: 'Nie można zmienić terminu rezerwacji, ponieważ sprzęt znajduje się obecnie w serwisie.'
      });
    }

    // Business rule: Reservations of the same equipment cannot overlap
    const conflictingReservation = findReservationConflict(
      db.reservations,
      reservation.equipmentId,
      startDate,
      endDate,
      reservation.id
    );

    if (conflictingReservation) {
      return res.status(409).json({
        success: false,
        message: `Konflikt terminów: Sprzęt „${reservation.equipmentName}” jest już zarezerwowany w terminie ${conflictingReservation.startDate} – ${conflictingReservation.endDate}. Dotychczasowy termin (${reservation.startDate} – ${reservation.endDate}) został zachowany.`
      });
    }

    reservation.startDate = startDate;
    reservation.endDate = endDate;
    reservation.purpose = purpose;
    reservation.updatedAt = new Date().toISOString();
    writeDb(db);

    res.json({
      success: true,
      message: 'Termin rezerwacji został pomyślnie zaktualizowany.',
      data: reservation
    });
  } catch (error) {
    console.error('rescheduleReservation error:', error);
    res.status(500).json({
      success: false,
      message: 'Błąd podczas zmiany terminu rezerwacji.'
    });
  }
};

export const addReservationComment = (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;
    const user = req.user;
    const db = readDb();

    const reservation = db.reservations.find(r => r.id === id);
    if (!reservation) {
      return res.status(404).json({
        success: false,
        message: 'Rezerwacja o podanym ID nie została odnaleziona.'
      });
    }

    // Security check: Only the reservation owner or a caretaker can comment
    if (!canModifyReservation(reservation, user)) {
      return res.status(403).json({
        success: false,
        message: 'Odmowa dostępu: Brak uprawnień do komentowania rezerwacji innego użytkownika.'
      });
    }

    // Business rule: Cannot add comments to cancelled, rejected, or returned reservations
    if (CLOSED_RESERVATION_STATUSES.includes(reservation.status)) {
      return res.status(400).json({
        success: false,
        message: 'Nie można dodać komentarza do anulowanej, odrzuconej lub zakończonej rezerwacji.'
      });
    }

    if (!Array.isArray(reservation.comments)) {
      reservation.comments = [];
    }

    const newComment = {
      id: `cmt-${Date.now()}`,
      authorId: user.id,
      authorName: user.name,
      authorRole: user.role,
      text,
      createdAt: new Date().toISOString()
    };

    reservation.comments.push(newComment);
    reservation.updatedAt = new Date().toISOString();
    writeDb(db);

    res.status(201).json({
      success: true,
      message: 'Komentarz został dodany do rezerwacji.',
      data: reservation,
      comment: newComment
    });
  } catch (error) {
    console.error('addReservationComment error:', error);
    res.status(500).json({
      success: false,
      message: 'Błąd podczas dodawania komentarza do rezerwacji.'
    });
  }
};
