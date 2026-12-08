// Input sanitization helper to prevent XSS
export const sanitizeString = (str) => {
  if (typeof str !== 'string') return '';
  return str
    .trim()
    .replace(/[<>]/g, '') // Strip basic HTML tags
    .substring(0, 1000); // Prevent payload overload
};

export const validateRegister = (req, res, next) => {
  const { name, email, password, role } = req.body;

  if (!name || typeof name !== 'string' || sanitizeString(name).length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Imię i nazwisko musi zawierać co najmniej 2 znaki.'
    });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || typeof email !== 'string' || !emailRegex.test(email.trim())) {
    return res.status(400).json({
      success: false,
      message: 'Podaj poprawny adres e-mail (np. jan@szkola.pl).'
    });
  }

  const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,128}$/;
  if (!password || typeof password !== 'string' || !strongPasswordRegex.test(password)) {
    return res.status(400).json({
      success: false,
      message: 'Hasło musi mieć min. 8 znaków oraz zawierać małą literę, wielką literę i cyfrę.'
    });
  }

  // Prevent privilege escalation via public registration
  if (role && role !== 'student') {
    return res.status(403).json({
      success: false,
      message: 'Odmowa dostępu: Publiczna rejestracja pozwala utworzyć wyłącznie konto ucznia.'
    });
  }

  req.body.name = sanitizeString(name);
  req.body.email = email.trim().toLowerCase();
  req.body.role = 'student';
  next();
};

export const validateLogin = (req, res, next) => {
  const { email, password } = req.body;

  if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'Wszystkie pola (email i hasło) są wymagane.'
    });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    return res.status(400).json({
      success: false,
      message: 'Podaj poprawny format adresu e-mail.'
    });
  }

  req.body.email = email.trim().toLowerCase();
  next();
};

const getLocalTodayStr = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const validateReservationFields = (req, res) => {
  const { startDate, endDate, purpose } = req.body;
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

  if (!startDate || !dateRegex.test(startDate)) {
    res.status(400).json({
      success: false,
      message: 'Niepoprawny format daty początkowej (oczekiwany: RRRR-MM-DD).'
    });
    return false;
  }

  if (!endDate || !dateRegex.test(endDate)) {
    res.status(400).json({
      success: false,
      message: 'Niepoprawny format daty końcowej (oczekiwany: RRRR-MM-DD).'
    });
    return false;
  }

  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    res.status(400).json({
      success: false,
      message: 'Podano nieprawidłową datę.'
    });
    return false;
  }

  // Security check: Start date cannot be before today
  if (startDate < getLocalTodayStr()) {
    res.status(400).json({
      success: false,
      message: 'Data początkowa nie może być wcześniejsza niż dzisiejsza.'
    });
    return false;
  }

  // Security check: End date cannot be before start date
  if (endDate < startDate) {
    res.status(400).json({
      success: false,
      message: 'Błąd walidacji: Data końcowa nie może być wcześniejsza niż data początkowa.'
    });
    return false;
  }

  if (!purpose || sanitizeString(purpose).length < 5) {
    res.status(400).json({
      success: false,
      message: 'Cel rezerwacji musi zawierać co najmniej 5 znaków.'
    });
    return false;
  }

  req.body.purpose = sanitizeString(purpose);
  return true;
};

export const validateReservation = (req, res, next) => {
  if (!req.body.equipmentId) {
    return res.status(400).json({
      success: false,
      message: 'Wybierz sprzęt do rezerwacji.'
    });
  }

  if (!validateReservationFields(req, res)) return;
  next();
};

export const validateReservationReschedule = (req, res, next) => {
  if (!validateReservationFields(req, res)) return;
  next();
};

export const validateComment = (req, res, next) => {
  const { text } = req.body;
  const sanitized = sanitizeString(text);

  if (!sanitized || sanitized.length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Treść komentarza musi zawierać co najmniej 2 znaki.'
    });
  }

  if (sanitized.length > 500) {
    return res.status(400).json({
      success: false,
      message: 'Komentarz nie może przekraczać 500 znaków.'
    });
  }

  req.body.text = sanitized;
  next();
};

export const validateEquipment = (req, res, next) => {
  const { name, category, description, serialNumber, location } = req.body;

  if (!name || sanitizeString(name).length < 3) {
    return res.status(400).json({
      success: false,
      message: 'Nazwa sprzętu musi zawierać co najmniej 3 znaki.'
    });
  }

  if (!category || sanitizeString(category).length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Kategoria sprzętu jest wymagana.'
    });
  }

  if (!serialNumber || sanitizeString(serialNumber).length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Numer seryjny sprzętu jest wymagany.'
    });
  }

  req.body.name = sanitizeString(name);
  req.body.category = sanitizeString(category);
  req.body.description = sanitizeString(description || '');
  req.body.serialNumber = sanitizeString(serialNumber);
  req.body.location = sanitizeString(location || 'Pracownia szkolna');
  next();
};
