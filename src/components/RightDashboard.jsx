import React from 'react';
import { getScoreColor, getScoreLabel, getGridLabelByType } from '../utils/analysisEngine.js';
import './RightDashboard.css';

function ScoreRing({ score, size = 128, strokeWidth = 9 }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const colorClass = getScoreColor(score);

  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle
          className="score-ring-bg"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <circle
          className={`score-ring-fill ${colorClass}`}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="score-ring-value">
        <span className="score-number">{score}</span>
        <span className={`score-label ${colorClass}`}>{getScoreLabel(score)}</span>
      </div>
    </div>
  );
}

function ScoreBar({ label, score }) {
  const colorClass = getScoreColor(score);
  return (
    <div className="score-bar-item">
      <div className="score-bar-header">
        <span className="score-bar-label">{label}</span>
        <span className={`score-bar-value ${colorClass}`}>{score}</span>
      </div>
      <div className="score-bar-track">
        <div
          className={`score-bar-fill ${colorClass}`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}

function HealthMetric({ label, value, description }) {
  const colorClass = getScoreColor(value);
  return (
    <div className="health-metric">
      <div className="health-metric-header">
        <div className="health-metric-label-group">
          <span className="health-metric-label">{label}</span>
          {description && (
            <span className="health-metric-description">{description}</span>
          )}
        </div>
        <span className={`health-metric-value ${colorClass}`}>{value}%</span>
      </div>
      <div className="health-metric-track">
        <div
          className={`health-metric-fill ${colorClass}`}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

function IssueCard({ issue }) {
  return (
    <div className={`issue-card severity-${issue.severity}`}>
      <div className="issue-header">
        <span className={`issue-severity ${issue.severity}`}>
          {issue.severity}
        </span>
        <span className="issue-category">{issue.category}</span>
      </div>
      <h4 className="issue-title">{issue.title}</h4>
      <p className="issue-description">{issue.description}</p>
    </div>
  );
}

function RecommendedGridCard({ recommendedGrid, currentGridType }) {
  const label = getGridLabelByType(recommendedGrid.gridType);
  const isMatch = recommendedGrid.gridType === currentGridType;
  const confidence = recommendedGrid.confidence;

  return (
    <div className={`recommended-grid-card ${isMatch ? 'match' : ''}`}>
      <div className="recommended-grid-header">
        <span className="recommended-grid-badge">Recommended Grid</span>
        {isMatch && <span className="recommended-grid-match">Active</span>}
      </div>
      <p className="recommended-grid-name">{label}</p>
      {confidence != null && (
        <p className="recommended-grid-confidence">Confidence: {confidence}%</p>
      )}
      <p className="recommended-grid-reason">{recommendedGrid.reason}</p>
    </div>
  );
}

function DashboardEmpty() {
  return (
    <div className="dashboard-empty">
      <div className="dashboard-empty-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2z"/>
          <path d="M21 19v-6a2 2 0 00-2-2h-2a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2z"/>
          <path d="M15 5v14M9 5v14"/>
        </svg>
      </div>
      <p className="dashboard-empty-text">
        Upload and analyze a design to see layout scores, health metrics, and AI-powered recommendations.
      </p>
    </div>
  );
}

function DashboardLoading() {
  return (
    <div className="dashboard-loading">
      <div className="loading-skeleton score-skeleton" />
      <div className="loading-skeleton bar-skeleton" />
      <div className="loading-skeleton bar-skeleton" />
      <div className="loading-skeleton bar-skeleton" />
      <div className="loading-skeleton bar-skeleton" />
      <div className="loading-skeleton health-skeleton" />
    </div>
  );
}

export default function RightDashboard({ analysis, hasImage, isAnalyzing, gridType }) {
  if (!hasImage) {
    return (
      <aside className="right-dashboard">
        <DashboardEmpty />
      </aside>
    );
  }

  if (isAnalyzing) {
    return (
      <aside className="right-dashboard">
        <DashboardLoading />
      </aside>
    );
  }

  if (!analysis) {
    return (
      <aside className="right-dashboard">
        <div className="dashboard-prompt">
          <div className="prompt-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
            </svg>
          </div>
          <p className="prompt-text">
            Click <strong>Analyze Layout</strong> to evaluate grid structure, alignment, spacing, and visual balance.
          </p>
        </div>
      </aside>
    );
  }

  const {
    metrics,
    layoutHealth,
    recommendedGrid,
    issues,
    recommendations,
    layoutSummary,
  } = analysis;

  return (
    <aside className="right-dashboard">
      <div className="dashboard-content">
        <section className="dashboard-section overall-section">
          <h2 className="dashboard-section-title">Overall Layout Score</h2>
          <div className="overall-score dashboard-animate-in">
            <ScoreRing score={metrics.overall} />
          </div>
        </section>

        <section className="dashboard-section">
          <h2 className="dashboard-section-title">Score Breakdown</h2>
          <div className="score-bars">
            <ScoreBar label="Alignment" score={metrics.alignment} />
            <ScoreBar label="Spacing" score={metrics.spacing} />
            <ScoreBar label="Balance" score={metrics.balance} />
            <ScoreBar label="Hierarchy" score={metrics.hierarchy} />
            <ScoreBar label="Grid Compliance" score={metrics.gridCompliance} />
          </div>
        </section>

        {recommendedGrid && (
          <section className="dashboard-section recommended-section">
            <RecommendedGridCard
              recommendedGrid={recommendedGrid}
              currentGridType={gridType}
            />
          </section>
        )}

        {layoutHealth && (
          <section className="dashboard-section health-section">
            <h2 className="dashboard-section-title">Layout Health</h2>
            <div className="health-metrics">
              <HealthMetric
                label="Alignment Quality"
                value={layoutHealth.alignmentQuality}
                description={layoutHealth.descriptions?.alignmentQuality}
              />
              <HealthMetric
                label="Spacing Consistency"
                value={layoutHealth.spacingConsistency}
                description={layoutHealth.descriptions?.spacingConsistency}
              />
              <HealthMetric
                label="Visual Hierarchy"
                value={layoutHealth.visualHierarchy}
                description={layoutHealth.descriptions?.visualHierarchy}
              />
              <HealthMetric
                label="Grid Structure"
                value={layoutHealth.gridStructure}
                description={layoutHealth.descriptions?.gridStructure}
              />
              <HealthMetric
                label="Readability"
                value={layoutHealth.readability}
                description={layoutHealth.descriptions?.readability}
              />
            </div>
          </section>
        )}

        {issues.length > 0 && (
          <section className="dashboard-section">
            <h2 className="dashboard-section-title">
              Issues Found
              <span className="issue-count">{issues.length}</span>
            </h2>
            <div className="issues-list">
              {issues.map(issue => (
                <IssueCard key={issue.id} issue={issue} />
              ))}
            </div>
          </section>
        )}

        {recommendations.length > 0 && (
          <section className="dashboard-section recommendations-section">
            <h2 className="dashboard-section-title">Recommendations</h2>
            <ul className="recommendations-list">
              {recommendations.map((rec, i) => (
                <li key={i} className="recommendation-item">
                  <span className={`rec-dot ${rec.priority}`} />
                  <div className="recommendation-content">
                    <span className={`rec-priority-tag ${rec.priority}`}>{rec.priority}</span>
                    <span className="recommendation-text">{rec.text}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="dashboard-section summary-section">
          <h2 className="dashboard-section-title">
            <span className="ai-badge">AI</span>
            Layout Summary
          </h2>
          <p className="layout-summary">{layoutSummary}</p>
        </section>
      </div>
    </aside>
  );
}
