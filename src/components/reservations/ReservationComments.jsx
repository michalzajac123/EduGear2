import { useState } from 'react';
import { MessageSquare, Send, AlertCircle } from 'lucide-react';
import { reservationService } from '../../services/reservationService';
import { useNotification } from '../../context/NotificationContext';

const CLOSED_STATUSES = ['cancelled', 'rejected', 'returned'];

/**
 * Reusable comments thread for a reservation, shared between student and caretaker views.
 */
export default function ReservationComments({ reservation, onCommentAdded }) {
  const { notify } = useNotification();
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const comments = Array.isArray(reservation.comments) ? reservation.comments : [];
  const isClosed = CLOSED_STATUSES.includes(reservation.status);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setError('Treść komentarza musi zawierać co najmniej 2 znaki.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await reservationService.addComment(reservation.id, trimmed);
      setText('');
      notify('Komentarz został dodany do rezerwacji.', 'success');
      if (onCommentAdded && res.data) {
        onCommentAdded(res.data);
      }
    } catch (err) {
      setError(err.message || 'Nie udało się dodać komentarza.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        background: '#f8fafc',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-md)',
        padding: '0.875rem 1rem',
        marginBottom: '1rem'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          fontSize: '0.8125rem',
          fontWeight: 600,
          color: 'var(--text-main)',
          marginBottom: comments.length > 0 || !isClosed ? '0.75rem' : 0
        }}
      >
        <MessageSquare size={15} color="var(--primary)" />
        <span>Komentarze do rezerwacji ({comments.length})</span>
      </div>

      {comments.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.75rem' }}>
          {comments.map((cmt) => (
            <div
              key={cmt.id}
              style={{
                background: '#ffffff',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-sm)',
                padding: '0.625rem 0.75rem',
                fontSize: '0.8125rem'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  marginBottom: '0.25rem',
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <strong style={{ color: 'var(--text-main)' }}>{cmt.authorName}</strong>
                  <span
                    className={`badge ${cmt.authorRole === 'caretaker' ? 'badge-role' : 'badge-returned'}`}
                    style={{ fontSize: '0.6875rem', padding: '0.1rem 0.45rem' }}
                  >
                    {cmt.authorRole === 'caretaker' ? 'Opiekun' : 'Uczeń'}
                  </span>
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>
                  {new Date(cmt.createdAt).toLocaleDateString('pl-PL')}{' '}
                  {new Date(cmt.createdAt).toLocaleTimeString('pl-PL', {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
              </div>
              <div style={{ color: 'var(--text-main)' }}>{cmt.text}</div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="alert alert-error" style={{ padding: '0.625rem 0.875rem', marginBottom: '0.75rem' }}>
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{error}</span>
        </div>
      )}

      {isClosed ? (
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
          Dodawanie komentarzy jest zablokowane dla anulowanych, odrzuconych i zakończonych rezerwacji.
        </p>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="form-input"
            style={{ flex: 1, minWidth: '200px', padding: '0.5rem 0.75rem', fontSize: '0.8125rem' }}
            placeholder="Napisz komentarz lub pytanie dotyczące odbioru sprzętu..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            disabled={submitting}
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={submitting}
          >
            <Send size={13} />
            {submitting ? 'Wysyłanie...' : 'Dodaj komentarz'}
          </button>
        </form>
      )}
    </div>
  );
}
