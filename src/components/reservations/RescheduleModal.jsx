import { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import { useNotification } from '../../context/NotificationContext';
import { reservationService } from '../../services/reservationService';
import { Calendar, AlertCircle, Info } from 'lucide-react';

const getLocalTodayStr = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Modal for rescheduling an active reservation and updating its purpose.
 * Preserves existing reservation data if server-side conflict or validation fails.
 */
export default function RescheduleModal({ isOpen, onClose, reservation, onSuccess }) {
  const { notify } = useNotification();
  const todayStr = getLocalTodayStr();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [purpose, setPurpose] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && reservation) {
      setStartDate(reservation.startDate || todayStr);
      setEndDate(reservation.endDate || todayStr);
      setPurpose(reservation.purpose || '');
      setError('');
    }
  }, [isOpen, reservation, todayStr]);

  if (!reservation) return null;

  const validateForm = () => {
    if (!startDate) return 'Wybierz nową datę początkową.';
    if (!endDate) return 'Wybierz nową datę końcową.';
    if (startDate < todayStr) return 'Data początkowa nie może być wcześniejsza niż dzisiaj.';
    if (endDate < startDate) return 'Data końcowa nie może być wcześniejsza niż data początkowa.';
    if (!purpose.trim() || purpose.trim().length < 5) {
      return 'Cel rezerwacji musi zawierać co najmniej 5 znaków.';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      const res = await reservationService.rescheduleReservation(reservation.id, {
        startDate,
        endDate,
        purpose: purpose.trim()
      });

      notify('Termin rezerwacji został pomyślnie zmieniony!', 'success');
      onClose();
      if (onSuccess) onSuccess(res.data);
    } catch (err) {
      setError(err.message || 'Nie udało się zmienić terminu rezerwacji.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Zmiana terminu rezerwacji">
      <div style={{ marginBottom: '1.25rem' }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-light)', fontWeight: 600 }}>
          Rezerwacja #{reservation.id}
        </span>
        <h4 style={{ margin: '0.25rem 0 0 0' }}>{reservation.equipmentName}</h4>
      </div>

      <div
        style={{
          background: 'var(--info-bg)',
          border: '1px solid #bae6fd',
          borderRadius: 'var(--radius-md)',
          padding: '0.75rem',
          marginBottom: '1.25rem',
          fontSize: '0.8125rem',
          color: '#0369a1',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem'
        }}
      >
        <Info size={16} style={{ flexShrink: 0 }} />
        <span>
          Aktualny termin: <strong>{reservation.startDate} &rarr; {reservation.endDate}</strong>
        </span>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="form-group">
            <label className="form-label">Nowa data od:</label>
            <input
              type="date"
              className="form-input"
              value={startDate}
              min={todayStr}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate < e.target.value) {
                  setEndDate(e.target.value);
                }
              }}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Nowa data do:</label>
            <input
              type="date"
              className="form-input"
              value={endDate}
              min={startDate || todayStr}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Cel wypożyczenia</label>
          <textarea
            className="form-textarea"
            rows="3"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            required
          />
          <span className="form-hint">
            System sprawdzi na serwerze, czy nowy termin nie koliduje z innymi rezerwacjami tego sprzętu.
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
            Anuluj
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Calendar size={15} />
            {loading ? 'Zapisywanie...' : 'Zapisz nowy termin'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
