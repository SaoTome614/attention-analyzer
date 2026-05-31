import React, { useEffect, useMemo, useState } from "react";

const TASKS = [
  { key: "reaction_speed", label: "反応速度" },
  { key: "inhibitory_control", label: "抑制制御" },
  { key: "multi_task", label: "マルチタスク" },
  { key: "sustained_attention", label: "持続性注意" }
];

function RecentResults({ reportData, reportLoading, reportError, reportUsername }) {
  const [metric, setMetric] = useState("reaction_speed");
  const [visibleCount, setVisibleCount] = useState(0);

  const samples = useMemo(() => {
    const taskEntry = (reportData && reportData.tasks && reportData.tasks[metric]) || (reportData && reportData[metric]) || {};
    let arr = taskEntry?.recent || taskEntry?.last10 || taskEntry?.history || taskEntry?.scores || taskEntry?.samples || [];

    if (!Array.isArray(arr) || arr.length === 0) {
      arr = (reportData && reportData.recent && reportData.recent[metric]) || arr;
    }

    if (!Array.isArray(arr)) arr = [];

    // Take up to last 10 entries, but do NOT pad — show only the performed runs
    const last = arr.slice(-10);

    return last.map((v) => {
      if (typeof v === "number") return Math.max(0, Math.min(100, Math.round(v * 10) / 10));
      if (v && typeof v.value === "number") return Math.max(0, Math.min(100, Math.round(v.value * 10) / 10));
      return null;
    }).filter((v) => v !== null);
  }, [reportData, metric]);

  const N = samples.length;
  const TICKS = 10;

  const width = 480;
  const height = 240;
  const padding = { top: 20, right: 10, bottom: 28, left: 60 };
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;
  const profileTitle = `${reportUsername || "ユーザー"}の注意プロファイル`;
  const headerBelowStyle = {
    position: "absolute",
    left: "75%",
    top: "calc(50% + 120px + 13px)",
    transform: "translateX(-50%)",
    display: "flex",
    gap: "15px",
    alignItems: "center"
  };

  useEffect(() => {
    if (N === 0) {
      setVisibleCount(0);
      return undefined;
    }

    setVisibleCount(1);

    if (N === 1) {
      return undefined;
    }

    const timers = [];
    for (let i = 1; i < N; i += 1) {
      timers.push(window.setTimeout(() => {
        setVisibleCount(i + 1);
      }, i * 420));
    }

    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
    };
  }, [N, metric, reportData, reportLoading, reportError]);

  const xForIndex = (i) => {
    if (TICKS <= 1) return padding.left + plotW / 2;
    return padding.left + (plotW * (i / (TICKS - 1)));
  };
  const yForValue = (v) => padding.top + ((100 - (v ?? 0)) / 100) * plotH;

  // If report is loading (or not yet fetched), still show axis + dropdowns,
  // and render a centered loading overlay text above them.
  if (reportLoading || reportData === null) {
    const width = 480;
    const height = 240;
    const padding = { top: 20, right: 10, bottom: 28, left: 60 };
    const plotW = width - padding.left - padding.right;
    const plotH = height - padding.top - padding.bottom;
    const TICKS = 10;
    const xForIndex = (i) => {
      if (TICKS <= 1) return padding.left + plotW / 2;
      return padding.left + (plotW * (i / (TICKS - 1)));
    };

    return (
      <>
        <div className="report-recent">
          <div className="report-recent-profile-title">{profileTitle}</div>
          <svg className="recent-chart" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-label="直近10回の結果チャート">
          {/* axis grid */}
          {([100, 75, 50, 25, 0]).map((val) => {
            const y = padding.top + ((100 - val) / 100) * plotH;
            return (
              <g key={val}>
                <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="rgba(60,118,235,0.22)" strokeWidth="1" />
                <text x={padding.left - 25} y={y} fill="#667085" fontSize="11" textAnchor="end" dominantBaseline="central">
                  {val}
                </text>
              </g>
            );
          })}

          {/* x ticks */}
          {Array.from({ length: TICKS }).map((_, i) => (
            <text key={`xtick${i}`} x={xForIndex(i)} y={height - 6} fill="#667085" fontSize="11" textAnchor="middle">
              {i + 1}
            </text>
          ))}

          {/* background for contrast */}
          <rect x="0" y="0" width={width} height={height} fill="#ffffff" fillOpacity="0" />

          {/* loading overlay centered in the SVG (match radar styles) */}
          {(() => {
            const hasFetchedReport = reportData !== null;
            const loadingText = (!reportLoading && (reportError || hasFetchedReport)) ? "読み込み失敗" : "結果を読み込み中...";
            const approxCharWidth = 10;
            const paddingBox = 40;
            const valueBoxW = 36;
            const valueBoxH = 18;
            const loadW = Math.max(valueBoxW + 48, loadingText.length * approxCharWidth + paddingBox);
            const loadH = valueBoxH + 6;
            const cx = padding.left + plotW / 2;
            const cy = padding.top + plotH / 2;
            const rx = cx - loadW / 2;
            const ry = cy - loadH / 2;

            return (
              <g key="loading">
                <rect x={rx} y={ry} width={loadW} height={loadH} fill="#ffffff" stroke="#ffffff" strokeWidth="1.2" />
                <text x={cx} y={cy + 1.5} className="report-data-value" style={{ fill: '#cf1f1f' }} textAnchor="middle" dominantBaseline="middle">{loadingText}</text>
              </g>
            );
          })()}

          </svg>
        </div>

        <div className="report-recent-header-below" style={headerBelowStyle}>
          <div className="report-recent-title">直近10回の結果</div>
          <select value={metric} onChange={(e) => setMetric(e.target.value)} aria-label="指標選択">
            {TASKS.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </>
    );
  }

  // Always show axis ticks 1..10. If no samples, render empty axes only.
  if (N === 0) {

    return (
      <>
        <div className="report-recent">
          <div className="report-recent-profile-title">{profileTitle}</div>
          <svg className="recent-chart" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-label="直近の結果チャート">
          {([100, 75, 50, 25, 0]).map((val) => {
            const y = yForValue(val);
            return (
              <g key={val}>
                <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="rgba(60,118,235,0.22)" strokeWidth="1" />
                <text x={padding.left - 25} y={y} fill="#667085" fontSize="11" textAnchor="end" dominantBaseline="central">
                  {val}
                </text>
              </g>
            );
          })}

          {Array.from({ length: TICKS }).map((_, i) => (
            <text key={`xtick${i}`} x={xForIndex(i)} y={height - 6} fill="#667085" fontSize="11" textAnchor="middle">
              {i + 1}
            </text>
          ))}
          </svg>
        </div>

        <div className="report-recent-header-below" style={headerBelowStyle}>
          <div className="report-recent-title">直近10回の結果</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <select value={metric} onChange={(e) => setMetric(e.target.value)} aria-label="指標選択">
              {TASKS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </>
    );
  }

  const points = samples.map((v, i) => {
    const x = xForIndex(i);
    const y = yForValue(v);
    return { x, y, v };
  });

  return (
      <>
        <div className="report-recent">
          <div className="report-recent-profile-title">{profileTitle}</div>
          <svg className="recent-chart" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-label="直近の結果チャート">
        {([100, 75, 50, 25, 0]).map((val) => {
          const y = yForValue(val);
          return (
            <g key={val}>
              <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="rgba(60,118,235,0.22)" strokeWidth="1" />
                <text x={padding.left - 25} y={y} fill="#667085" fontSize="11" textAnchor="end" dominantBaseline="central">
                {val}
              </text>
            </g>
          );
        })}

          {Array.from({ length: TICKS }).map((_, i) => (
            <text key={`x${i}`} x={xForIndex(i)} y={height - 6} fill="#667085" fontSize="11" textAnchor="middle">
              {i + 1}
            </text>
          ))}

        {points.length > 1 && points.slice(1, Math.max(visibleCount, 1)).map((point, i) => {
          const prev = points[i];
          const segmentLength = Math.hypot(point.x - prev.x, point.y - prev.y);
          return (
            <line
              key={`segment-${i}`}
              className="report-recent-segment"
              x1={prev.x}
              y1={prev.y}
              x2={point.x}
              y2={point.y}
              stroke="#cf1f1f"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              style={{
                "--segment-length": `${segmentLength}px`,
                strokeDasharray: segmentLength,
                strokeDashoffset: segmentLength,
              }}
            />
          );
        })}

        {points.slice(0, Math.max(visibleCount, 1)).map((p, i) => (
          <g key={i} className="report-recent-point">
            <text x={p.x} y={p.y - 8} fill="#cf1f1f" fontSize="11" textAnchor="middle" dominantBaseline="alphabetic">{Number.isInteger(p.v) ? String(p.v) : p.v.toFixed(1)}</text>
            <circle cx={p.x} cy={p.y} r="4" fill="#cf1f1f" stroke="#ffffff" strokeWidth="1" />
          </g>
        ))}
        </svg>
      </div>

      <div className="report-recent-header-below" style={headerBelowStyle}>
        <div className="report-recent-title">直近10回の結果</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select value={metric} onChange={(e) => setMetric(e.target.value)} aria-label="指標選択">
            {TASKS.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </>
  );
}

export default RecentResults;
