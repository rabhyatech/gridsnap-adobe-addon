import React from 'react';
import './EmptyState.css';

const USE_CASES = [
  {
    icon: '📱',
    label: 'Social Media Posts',
    hint: '4-column grid · alignment check',
  },
  {
    icon: '🎯',
    label: 'Marketing Banners',
    hint: '8-column grid · spacing analysis',
  },
  {
    icon: '📊',
    label: 'Presentations',
    hint: '12-column grid · hierarchy review',
  },
  {
    icon: '🖥️',
    label: 'UI Mockups',
    hint: 'Responsive grid · structure audit',
  },
];

const FEATURES = [
  'Alignment scoring',
  'Grid compliance',
  'Visual balance',
  'AI recommendations',
];

export default function EmptyState() {
  return (
    <div className="empty-state">
      <div className="empty-state-hero">
        <div className="empty-state-icon">
          <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="8" y="8" width="48" height="48" rx="6" stroke="currentColor" strokeWidth="2"/>
            <path d="M8 24h48M8 40h48M24 8v48M40 8v48" stroke="currentColor" strokeWidth="1.5" opacity="0.4"/>
            <circle cx="32" cy="32" r="5" fill="currentColor" opacity="0.25"/>
          </svg>
        </div>
        <h1 className="empty-state-title">GridSnap</h1>
        <p className="empty-state-subtitle">Smart Grid & Alignment Assistant</p>
        <p className="empty-state-description">
          Upload a design to analyze alignment, spacing, visual balance, and grid structure.
          Get actionable recommendations powered by layout intelligence.
        </p>
        <div className="empty-state-features">
          {FEATURES.map(feature => (
            <span key={feature} className="feature-pill">{feature}</span>
          ))}
        </div>
      </div>

      <div className="empty-state-supported">
        <span className="supported-label">Supported Design Types</span>
        <div className="supported-grid">
          {USE_CASES.map(({ icon, label, hint }) => (
            <div key={label} className="supported-item">
              <span className="supported-icon">{icon}</span>
              <div className="supported-content">
                <span className="supported-text">{label}</span>
                <span className="supported-hint">{hint}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="empty-state-cta">
          Drag and drop a design in the left panel to begin →
        </p>
      </div>
    </div>
  );
}
