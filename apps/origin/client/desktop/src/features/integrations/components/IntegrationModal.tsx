/**
 * Integration Configuration Modal
 *
 * Dynamic form for configuring integration credentials and settings.
 */

import React, { useState, useEffect, useCallback } from 'react';
import type { IntegrationDefinition, ConfigField, ConnectionTestResult } from '../types';
import { useIntegration } from '../context';

interface IntegrationModalProps {
  definition: IntegrationDefinition;
  isOpen: boolean;
  onClose: () => void;
  mode: 'connect' | 'configure';
}

export function IntegrationModal({
  definition,
  isOpen,
  onClose,
  mode,
}: IntegrationModalProps) {
  const { connection, connect, disconnect, testConnection, getCredential } = useIntegration(
    definition.id
  );

  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Initialize form with existing config and defaults
  useEffect(() => {
    async function loadValues() {
      const values: Record<string, unknown> = {};

      for (const field of definition.configFields) {
        // Set default value
        if (field.default !== undefined) {
          values[field.key] = field.default;
        }

        // Override with existing config
        if (connection?.config?.[field.key] !== undefined) {
          values[field.key] = connection.config[field.key];
        }

        // Load credentials (will show as masked in UI)
        if (field.type === 'password' && connection) {
          const cred = await getCredential(field.key);
          if (cred) {
            values[field.key] = cred;
          }
        }
      }

      setFormValues(values);
    }

    if (isOpen) {
      loadValues();
      setTestResult(null);
    }
  }, [isOpen, definition, connection, getCredential]);

  const handleFieldChange = useCallback((key: string, value: unknown) => {
    setFormValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setIsLoading(true);

      try {
        const success = await connect(formValues);
        if (success) {
          onClose();
        }
      } finally {
        setIsLoading(false);
      }
    },
    [connect, formValues, onClose]
  );

  const handleTest = useCallback(async () => {
    setIsTesting(true);
    setTestResult(null);

    try {
      // First save the config
      await connect(formValues);
      // Then test
      const result = await testConnection();
      setTestResult(result);
    } finally {
      setIsTesting(false);
    }
  }, [connect, formValues, testConnection]);

  const handleDisconnect = useCallback(async () => {
    await disconnect();
    onClose();
  }, [disconnect, onClose]);

  if (!isOpen) return null;

  const requiredFields = definition.configFields.filter((f) => f.required);
  const optionalFields = definition.configFields.filter((f) => !f.required);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="integration-modal" onClick={(e) => e.stopPropagation()}>
        <div className="integration-modal__header">
          <div className="integration-modal__title">
            <span className="integration-modal__icon">{definition.icon}</span>
            <h2>{mode === 'connect' ? 'Connect' : 'Configure'} {definition.name}</h2>
          </div>
          <button className="integration-modal__close" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="integration-modal__form">
          <p className="integration-modal__description">{definition.description}</p>

          {definition.docsUrl && (
            <a
              href={definition.docsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="integration-modal__docs-link"
            >
              View documentation
            </a>
          )}

          <div className="integration-modal__section">
            <h3>Authentication</h3>
            {requiredFields.map((field) => (
              <FormField
                key={field.key}
                field={field}
                value={formValues[field.key]}
                onChange={(value) => handleFieldChange(field.key, value)}
              />
            ))}
          </div>

          {optionalFields.length > 0 && (
            <div className="integration-modal__section">
              <button
                type="button"
                className="integration-modal__advanced-toggle"
                onClick={() => setShowAdvanced(!showAdvanced)}
              >
                {showAdvanced ? '[-]' : '[+]'} Settings ({optionalFields.length})
              </button>

              {showAdvanced && (
                <div className="integration-modal__advanced">
                  {optionalFields.map((field) => (
                    <FormField
                      key={field.key}
                      field={field}
                      value={formValues[field.key]}
                      onChange={(value) => handleFieldChange(field.key, value)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {testResult && (
            <div
              className={`integration-modal__test-result ${
                testResult.success ? 'integration-modal__test-result--success' : 'integration-modal__test-result--error'
              }`}
            >
              <span>{testResult.success ? 'OK' : 'FAIL'}</span>
              <span>{testResult.message}</span>
              {testResult.latencyMs && <span>({testResult.latencyMs}ms)</span>}
            </div>
          )}

          {connection?.status === 'connected' && (
            <div className="integration-modal__status">
              <span className="integration-modal__status-dot" />
              <span>Connected</span>
              {connection.connectedAt && (
                <span className="integration-modal__status-date">
                  since {new Date(connection.connectedAt).toLocaleDateString()}
                </span>
              )}
            </div>
          )}

          <div className="integration-modal__actions">
            <button
              type="button"
              className="integration-modal__btn integration-modal__btn--secondary"
              onClick={handleTest}
              disabled={isTesting || isLoading}
            >
              {isTesting ? 'Testing...' : 'Test Connection'}
            </button>

            <div className="integration-modal__actions-right">
              {connection && (
                <button
                  type="button"
                  className="integration-modal__btn integration-modal__btn--danger"
                  onClick={handleDisconnect}
                  disabled={isLoading}
                >
                  Disconnect
                </button>
              )}
              <button
                type="submit"
                className="integration-modal__btn integration-modal__btn--primary"
                disabled={isLoading}
              >
                {isLoading ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// =============================================================================
// Form Field Component
// =============================================================================

interface FormFieldProps {
  field: ConfigField;
  value: unknown;
  onChange: (value: unknown) => void;
}

function FormField({ field, value, onChange }: FormFieldProps) {
  const [showPassword, setShowPassword] = useState(false);

  const inputId = `field-${field.key}`;

  return (
    <div className="form-field">
      <label htmlFor={inputId} className="form-field__label">
        {field.label}
        {field.required && <span className="form-field__required">*</span>}
      </label>

      {field.description && (
        <p className="form-field__description">{field.description}</p>
      )}

      {field.type === 'text' && (
        <input
          id={inputId}
          type="text"
          className="form-field__input"
          value={String(value || '')}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          required={field.required}
        />
      )}

      {field.type === 'password' && (
        <div className="form-field__password-wrapper">
          <input
            id={inputId}
            type={showPassword ? 'text' : 'password'}
            className="form-field__input"
            value={String(value || '')}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            required={field.required}
            autoComplete="off"
          />
          <button
            type="button"
            className="form-field__password-toggle"
            onClick={() => setShowPassword(!showPassword)}
            title={showPassword ? 'Hide' : 'Show'}
          >
            {showPassword ? 'HIDE' : 'SHOW'}
          </button>
        </div>
      )}

      {field.type === 'select' && field.options && (
        <select
          id={inputId}
          className="form-field__select"
          value={String(value || field.default || '')}
          onChange={(e) => onChange(e.target.value)}
          required={field.required}
        >
          {field.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      )}

      {field.type === 'number' && (
        <input
          id={inputId}
          type="number"
          className="form-field__input"
          value={value !== undefined ? Number(value) : (typeof field.default === 'number' ? field.default : '')}
          onChange={(e) => onChange(Number(e.target.value))}
          placeholder={field.placeholder}
          required={field.required}
          min={field.validation?.min}
          max={field.validation?.max}
        />
      )}

      {field.type === 'path' && (
        <div className="form-field__path-wrapper">
          <input
            id={inputId}
            type="text"
            className="form-field__input"
            value={String(value || '')}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            required={field.required}
          />
          <button
            type="button"
            className="form-field__browse-btn"
            onClick={() => {
              // TODO: Use Tauri file dialog
              console.log('Browse for path');
            }}
          >
            Browse
          </button>
        </div>
      )}

      {field.type === 'toggle' && (
        <label className="form-field__toggle">
          <input
            id={inputId}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) => onChange(e.target.checked)}
          />
          <span className="form-field__toggle-slider" />
        </label>
      )}
    </div>
  );
}
