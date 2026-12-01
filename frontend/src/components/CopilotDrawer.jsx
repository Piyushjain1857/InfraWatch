import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import { api, getApiErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../utils/i18n.jsx';

const ROLE_PROMPTS = {
  CITIZEN: [
    'What is the status of my complaint?',
    'How do I report a pothole?',
    'Which department handles streetlight issues?',
    'Are there similar complaints nearby?',
  ],
  FIELD_WORKER: [
    'Summarize my assigned tasks.',
    'Draft completion remarks for my active work order.',
  ],
  ADMIN: [
    "Summarize today's complaints.",
    'Which departments have overdue repairs?',
    'Summarize critical incidents.',
    'Generate a weekly performance summary.',
  ],
  DEPARTMENT_MANAGER: [
    "Summarize today's complaints.",
    'Which departments have overdue repairs?',
    'Summarize critical incidents.',
  ],
  SUPER_ADMIN: [
    "Summarize today's complaints.",
    'Which departments have overdue repairs?',
    'Generate a weekly performance summary.',
  ],
  AUDITOR: [
    'Summarize critical incidents.',
    'Generate a weekly performance summary.',
  ],
};

export function CopilotDrawer({ open, onClose }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [suggestedActions, setSuggestedActions] = useState([]);
  const [busy, setBusy] = useState(false);

  if (!open || !user) return null;

  const prompts = ROLE_PROMPTS[user.role] || ROLE_PROMPTS.CITIZEN;

  const sendMessage = async (text) => {
    const clean = String(text || input).trim();
    if (!clean || busy) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: clean }]);
    setBusy(true);
    try {
      const res = await api.post('/ai/copilot', {
        message: clean,
        conversationId,
      });
      const data = res.data?.data || {};
      setConversationId(data.conversationId || conversationId);
      setSuggestedActions(data.suggestedActions || []);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.reply || 'No response returned.', aiPowered: data.aiPowered },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: getApiErrorMessage(err, 'Unable to reach InfraWatch AI Copilot.') },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="iw-copilot-panel iw-no-print" aria-label="InfraWatch AI Copilot">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.875rem 1rem',
          borderBlockEnd: '1px solid var(--color-border)',
          backgroundColor: 'var(--color-sidebar-bg)',
          color: '#ffffff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Bot size={18} aria-hidden="true" />
          <div>
            <strong style={{ fontSize: '0.9rem', display: 'block' }}>{t('copilotTitle')}</strong>
            <span style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>
              Role scope: {user.role.replace(/_/g, ' ')}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="iw-btn iw-btn--ghost iw-btn--sm"
          aria-label="Close AI Copilot"
          onClick={onClose}
          style={{ color: '#ffffff', minHeight: '30px' }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '0.875rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {messages.length === 0 && (
          <div>
            <p className="iw-muted" style={{ fontSize: '0.82rem', marginBottom: '0.625rem' }}>
              Ask about authorized infrastructure records, procedures, or operational metrics.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {prompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="iw-btn iw-btn--secondary iw-btn--sm"
                  style={{ justifyContent: 'flex-start', whiteSpace: 'normal', textAlign: 'start' }}
                  onClick={() => sendMessage(q)}
                >
                  <Sparkles size={13} aria-hidden="true" />
                  <span>{q}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, idx) => (
          <div
            key={idx}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '90%',
              padding: '0.625rem 0.75rem',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
              backgroundColor: m.role === 'user' ? 'var(--color-primary-soft)' : 'var(--color-bg)',
              fontSize: '0.84rem',
              whiteSpace: 'pre-wrap',
            }}
          >
            {m.content}
          </div>
        ))}

        {suggestedActions.length > 0 && (
          <div className="iw-alert iw-alert--info" style={{ flexDirection: 'column', gap: '0.4rem' }}>
            <strong style={{ fontSize: '0.78rem' }}>Recommended Action (Requires Confirmation):</strong>
            {suggestedActions.map((act, idx) => (
              <button
                key={idx}
                type="button"
                className="iw-btn iw-btn--primary iw-btn--sm"
                onClick={() => {
                  if (act.complaintId) {
                    navigate(`/admin/complaints/${act.complaintId}`);
                    onClose();
                  }
                }}
              >
                {act.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        style={{
          display: 'flex',
          gap: '0.5rem',
          padding: '0.75rem',
          borderBlockStart: '1px solid var(--color-border)',
          background: 'var(--color-bg)',
        }}
      >
        <input
          type="text"
          className="iw-input"
          style={{ minHeight: '38px' }}
          placeholder="Ask InfraWatch AI..."
          aria-label="Ask InfraWatch AI Copilot"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={busy}
        />
        <button type="submit" className="iw-btn iw-btn--primary iw-btn--sm" disabled={busy || !input.trim()} aria-label="Send message">
          <Send size={15} aria-hidden="true" />
        </button>
      </form>
    </aside>
  );
}
