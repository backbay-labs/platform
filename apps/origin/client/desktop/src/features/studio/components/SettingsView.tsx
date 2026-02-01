/**
 * SettingsView - Organization settings and preferences
 */

import { useState } from "react";
import { useStudio } from "../StudioContext";

export function SettingsView() {
  const { state, updateOrganization } = useStudio();
  const { organization, loading } = state;

  const [editMode, setEditMode] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: organization?.name || "",
    slug: organization?.slug || "",
  });
  const [saving, setSaving] = useState(false);

  if (!organization) return null;

  const handleSave = async (field: string) => {
    setSaving(true);
    try {
      await updateOrganization({ [field]: formData[field as keyof typeof formData] });
      setEditMode(null);
    } catch {
      // Error handled in context
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      name: organization.name,
      slug: organization.slug,
    });
    setEditMode(null);
  };

  return (
    <div className="settings-view">
      {/* Organization Info */}
      <section className="settings-section">
        <h2>Organization Settings</h2>
        <p className="section-description">
          Manage your organization's profile and preferences.
        </p>

        <div className="settings-form">
          {/* Organization Name */}
          <div className="setting-row">
            <div className="setting-info">
              <label className="setting-label">Organization Name</label>
              <p className="setting-description">
                The display name for your organization.
              </p>
            </div>
            <div className="setting-control">
              {editMode === "name" ? (
                <div className="edit-inline">
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    autoFocus
                  />
                  <button
                    className="btn-save"
                    onClick={() => handleSave("name")}
                    disabled={saving}
                  >
                    Save
                  </button>
                  <button className="btn-cancel" onClick={handleCancel}>
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="display-inline">
                  <span className="setting-value">{organization.name}</span>
                  <button className="btn-edit" onClick={() => setEditMode("name")}>
                    Edit
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Organization Slug */}
          <div className="setting-row">
            <div className="setting-info">
              <label className="setting-label">Organization URL</label>
              <p className="setting-description">
                Your organization's unique URL identifier.
              </p>
            </div>
            <div className="setting-control">
              {editMode === "slug" ? (
                <div className="edit-inline">
                  <div className="slug-input">
                    <span className="slug-prefix">cyntra.io/</span>
                    <input
                      type="text"
                      value={formData.slug}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                        })
                      }
                      autoFocus
                    />
                  </div>
                  <button
                    className="btn-save"
                    onClick={() => handleSave("slug")}
                    disabled={saving}
                  >
                    Save
                  </button>
                  <button className="btn-cancel" onClick={handleCancel}>
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="display-inline">
                  <span className="setting-value">cyntra.io/{organization.slug}</span>
                  <button className="btn-edit" onClick={() => setEditMode("slug")}>
                    Edit
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Organization ID */}
          <div className="setting-row readonly">
            <div className="setting-info">
              <label className="setting-label">Organization ID</label>
              <p className="setting-description">
                Your unique organization identifier (read-only).
              </p>
            </div>
            <div className="setting-control">
              <code className="setting-code">{organization.id}</code>
            </div>
          </div>
        </div>
      </section>

      {/* Preferences */}
      <section className="settings-section">
        <h2>Preferences</h2>

        <div className="settings-form">
          <div className="setting-row">
            <div className="setting-info">
              <label className="setting-label">Email Notifications</label>
              <p className="setting-description">
                Receive email updates about billing and team activity.
              </p>
            </div>
            <div className="setting-control">
              <label className="toggle">
                <input type="checkbox" defaultChecked />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <label className="setting-label">Usage Alerts</label>
              <p className="setting-description">
                Get notified when approaching plan limits.
              </p>
            </div>
            <div className="setting-control">
              <label className="toggle">
                <input type="checkbox" defaultChecked />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <label className="setting-label">Weekly Digest</label>
              <p className="setting-description">
                Receive weekly summaries of organization activity.
              </p>
            </div>
            <div className="setting-control">
              <label className="toggle">
                <input type="checkbox" />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* Security */}
      <section className="settings-section">
        <h2>Security</h2>

        <div className="settings-form">
          <div className="setting-row">
            <div className="setting-info">
              <label className="setting-label">Two-Factor Authentication</label>
              <p className="setting-description">
                Require 2FA for all team members.
              </p>
            </div>
            <div className="setting-control">
              <label className="toggle">
                <input type="checkbox" />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <label className="setting-label">Session Timeout</label>
              <p className="setting-description">
                Automatically log out inactive users.
              </p>
            </div>
            <div className="setting-control">
              <select className="select-control" defaultValue="24h">
                <option value="1h">1 hour</option>
                <option value="8h">8 hours</option>
                <option value="24h">24 hours</option>
                <option value="7d">7 days</option>
                <option value="never">Never</option>
              </select>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <label className="setting-label">IP Allowlist</label>
              <p className="setting-description">
                Restrict access to specific IP addresses.
              </p>
            </div>
            <div className="setting-control">
              <button className="btn-configure">Configure</button>
            </div>
          </div>
        </div>
      </section>

      {/* API Keys */}
      <section className="settings-section">
        <h2>API Keys</h2>
        <p className="section-description">
          Manage API keys for programmatic access.
        </p>

        <div className="api-keys-list">
          <div className="api-key-item">
            <div className="key-info">
              <span className="key-name">Production Key</span>
              <code className="key-value">sk-prod-****...****3f2a</code>
              <span className="key-created">Created Jan 15, 2025</span>
            </div>
            <div className="key-actions">
              <button className="btn-regenerate">Regenerate</button>
              <button className="btn-revoke">Revoke</button>
            </div>
          </div>
          <div className="api-key-item">
            <div className="key-info">
              <span className="key-name">Development Key</span>
              <code className="key-value">sk-dev-****...****8b1c</code>
              <span className="key-created">Created Dec 3, 2024</span>
            </div>
            <div className="key-actions">
              <button className="btn-regenerate">Regenerate</button>
              <button className="btn-revoke">Revoke</button>
            </div>
          </div>
        </div>
        <button className="btn-add-key">+ Create API Key</button>
      </section>

      {/* Danger Zone */}
      <section className="settings-section danger">
        <h2>Danger Zone</h2>

        <div className="danger-actions">
          <div className="danger-item">
            <div className="danger-info">
              <span className="danger-title">Transfer Ownership</span>
              <p className="danger-description">
                Transfer this organization to another team member.
              </p>
            </div>
            <button className="btn-danger-secondary">Transfer</button>
          </div>

          <div className="danger-item">
            <div className="danger-info">
              <span className="danger-title">Delete Organization</span>
              <p className="danger-description">
                Permanently delete this organization and all associated data.
                This action cannot be undone.
              </p>
            </div>
            <button className="btn-danger">Delete Organization</button>
          </div>
        </div>
      </section>
    </div>
  );
}
