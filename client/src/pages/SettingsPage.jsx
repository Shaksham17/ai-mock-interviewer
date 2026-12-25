import { useState } from "react";
import { Bell, Check, LockKeyhole, UserRound } from "lucide-react";
import { Card, PageHeader, SampleNotice } from "../components/ui.jsx";

export default function SettingsPage() {
  const [reminders, setReminders] = useState(true);
  const [weeklySummary, setWeeklySummary] = useState(false);
  const [saved, setSaved] = useState(false);

  function savePreferences(event) {
    event.preventDefault();
    setSaved(true);
  }

  return (
    <div className="content-page settings-page">
      <PageHeader
        eyebrow="YOUR WORKSPACE"
        title="Settings"
        description="A few preferences to make this space feel like yours."
      />
      <SampleNotice>Account settings are a frontend preview; changes are not saved to an account or server.</SampleNotice>

      <form className="settings-form" onSubmit={savePreferences}>
        <Card className="settings-card">
          <div className="settings-section-title"><span className="settings-icon"><UserRound size={16} /></span><div><h2>Profile</h2><p>Basic details associated with this sample workspace.</p></div></div>
          <div className="settings-fields">
            <label className="settings-field"><span>Display name</span><input defaultValue="Alex Morgan" readOnly /></label>
            <label className="settings-field"><span>Email address</span><input defaultValue="alex.morgan@example.com" type="email" readOnly /></label>
          </div>
          <div className="settings-readonly"><LockKeyhole size={14} /> Profile details are read-only in this preview.</div>
        </Card>

        <Card className="settings-card">
          <div className="settings-section-title"><span className="settings-icon"><Bell size={16} /></span><div><h2>Preferences</h2><p>Choose which practice reminders you’d like to see.</p></div></div>
          <label className="toggle-row"><span><strong>Practice reminders</strong><small>Occasional nudges to keep your practice consistent.</small></span><input type="checkbox" checked={reminders} onChange={(event) => { setReminders(event.target.checked); setSaved(false); }} /><span className="toggle-switch" /></label>
          <label className="toggle-row"><span><strong>Weekly progress summary</strong><small>A weekly recap of completed practice sessions.</small></span><input type="checkbox" checked={weeklySummary} onChange={(event) => { setWeeklySummary(event.target.checked); setSaved(false); }} /><span className="toggle-switch" /></label>
          <div className="settings-save-row">
            {saved && <span className="saved-message" role="status"><Check size={14} /> Updated in this preview only</span>}
            <button className="button button-primary" type="submit">Save preferences</button>
          </div>
        </Card>
      </form>
    </div>
  );
}
