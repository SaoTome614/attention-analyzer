import React, { useEffect, useMemo, useState, useRef } from "react";

const TASKS = [
  { key: "reaction_speed", label: "反応速度" },
  { key: "inhibitory_control", label: "抑制制御" },
  { key: "multi_task", label: "マルチタスク" },
  { key: "sustained_attention", label: "持続性注意" }
];

function RecentResults({ reportData, reportLoading, reportError, reportUsername }) {
  const [metric, setMetric] = useState("reaction_speed");
  const [visibleCount, setVisibleCount] = useState(0);

  const recentPoints = useMemo(() => {
    const taskEntry = (reportData && reportData.tasks && reportData.tasks[metric]) || (reportData && reportData[metric]) || {};
    const recentValues = taskEntry?.recent || taskEntry?.last10 || taskEntry?.history || taskEntry?.scores || taskEntry?.samples || [];
    const recentFatigues = taskEntry?.recentFatigues || taskEntry?.fatigues || [];

    let arr = recentValues;
    if (!Array.isArray(arr) || arr.length === 0) {
      arr = (reportData && reportData.recent && reportData.recent[metric]) || arr;
    }

    if (!Array.isArray(arr)) arr = [];

    return arr
      .slice(-10)
      .map((value, index) => {
        const normalizedValue = typeof value === "number"
          ? value
          : (value && typeof value.value === "number" ? value.value : null);

        if (normalizedValue === null) return null;

        const fatigueValue = Array.isArray(recentFatigues) ? recentFatigues[index] : null;
        const normalizedFatigue = Number.isInteger(Number(fatigueValue)) ? Number(fatigueValue) : null;

        return {
          value: Math.max(0, Math.min(100, Math.round(normalizedValue * 10) / 10)),
          fatigueLevel: normalizedFatigue >= 1 && normalizedFatigue <= 5 ? normalizedFatigue : null
        };
      })
      .filter((value) => value !== null);
  }, [reportData, metric]);

  const N = recentPoints.length;
  const TICKS = 10;
  const containerRef = useRef(null);
  const [size, setSize] = useState({ width: 480, height: 240 });

  const padding = { top: 20, right: 10, bottom: 28, left: 60 };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    function updateSize() {
      const clientW = Math.max(200, Math.min(480, Math.floor(el.clientWidth || 480)));
      const clientH = Math.round(clientW * 0.5);
      setSize({ width: clientW, height: clientH });
    }

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener("resize", updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateSize);
    };
  }, []);

  const width = size.width;
  const height = size.height;
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;
  const profileTitle = `${reportUsername || "ユーザー"}の注意プロファイル`;
  const headerBelow = (
    <div
      className="report-recent-header-below"
      style={{ width: "100%", display: "flex", gap: "15px", alignItems: "center", justifyContent: "center" }}
    >
      <div className="report-recent-title">直近10回の結果</div>
      <select className="report-recent-select" value={metric} onChange={(event) => setMetric(event.target.value)} aria-label="指標選択">
        {TASKS.map((task) => (
          <option key={task.key} value={task.key}>
            {task.label}
          </option>
        ))}
      </select>
    </div>
  );
  const hasFailedToLoad = Boolean(reportError) || (!reportLoading && reportData !== null && N === 0);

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
      timers.push(
        window.setTimeout(() => {
          setVisibleCount(i + 1);
        }, i * 420)
      );
    }

    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
    };
  }, [N, metric, reportData, reportLoading, reportError]);

  const xForIndex = (index) => {
    if (TICKS <= 1) return padding.left + plotW / 2;
    return padding.left + plotW * (index / (TICKS - 1));
  };

  const yForValue = (value) => padding.top + ((100 - (value ?? 0)) / 100) * plotH;

  const renderGrid = () => (
    <>
      {([100, 75, 50, 25, 0]).map((value) => {
        const y = padding.top + ((100 - value) / 100) * plotH;
        return (
          <g key={value}>
            <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="rgba(60,118,235,0.22)" strokeWidth="1" />
            <text x={padding.left - 25} y={y} fill="#667085" fontSize="11" textAnchor="end" dominantBaseline="central">
              {value}
            </text>
          </g>
        );
      })}

      {Array.from({ length: TICKS }).map((_, index) => (
        <text key={`xtick${index}`} x={xForIndex(index)} y={height - 6} fill="#667085" fontSize="11" textAnchor="middle">
          {index + 1}
        </text>
      ))}
    </>
  );

  const renderBadge = (text) => {
    const approxCharWidth = 10;
    const paddingBox = 40;
    const valueBoxW = 36;
    const valueBoxH = 18;
    const loadW = Math.max(valueBoxW + 48, text.length * approxCharWidth + paddingBox);
    const loadH = valueBoxH + 6;
    const cx = padding.left + plotW / 2;
    const cy = padding.top + plotH / 2;

    return (
      <g>
        <rect x={cx - loadW / 2} y={cy - loadH / 2} width={loadW} height={loadH} fill="#ffffff" stroke="#ffffff" strokeWidth="1.2" />
        <text x={cx} y={cy + 1.5} className="report-data-value" style={{ fill: "#cf1f1f" }} textAnchor="middle" dominantBaseline="middle">
          {text}
        </text>
      </g>
    );
  };

  if (reportLoading || reportData === null) {
    return (
      <>
        <div className="report-recent" ref={containerRef}>
          <div className="report-recent-profile-title">{profileTitle}</div>
          <svg className="recent-chart" width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" aria-label="直近10回の結果チャート">
            {renderGrid()}
            {renderBadge(hasFailedToLoad ? "読み込み失敗" : "結果を読み込み中...")}
          </svg>
        </div>
        {headerBelow}
      </>
    );
  }

  if (N === 0) {
    return (
      <>
        <div className="report-recent" ref={containerRef}>
          <div className="report-recent-profile-title">{profileTitle}</div>
          <svg className="recent-chart" width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" aria-label="直近の結果チャート">
            {renderGrid()}
            {renderBadge("読み込み失敗")}
          </svg>
        </div>
        {headerBelow}
      </>
    );
  }

  const points = recentPoints.map((point, index) => ({
    x: xForIndex(index),
    y: yForValue(point.value),
    v: point.value,
    fatigueLevel: point.fatigueLevel
  }));

  return (
    <>
      <div className="report-recent" ref={containerRef}>
        <div className="report-recent-profile-title">{profileTitle}</div>
        <svg className="recent-chart" width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" aria-label="直近の結果チャート">
          {renderGrid()}

          {points.length > 1 &&
            points.slice(1, Math.max(visibleCount, 1)).map((point, index) => {
              const previous = points[index];
              const segmentLength = Math.hypot(point.x - previous.x, point.y - previous.y);
              return (
                <line
                  key={`segment-${index}`}
                  className="report-recent-segment"
                  x1={previous.x}
                  y1={previous.y}
                  x2={point.x}
                  y2={point.y}
                  stroke="#cf1f1f"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  style={{
                    "--segment-length": `${segmentLength}px`,
                    strokeDasharray: segmentLength,
                    strokeDashoffset: segmentLength
                  }}
                />
              );
            })}

          {points.slice(0, Math.max(visibleCount, 1)).map((point, index) => (
            <g key={index} className="report-recent-point">
              <text x={point.x} y={point.y - 8} fill="#cf1f1f" fontSize="11" textAnchor="middle" dominantBaseline="alphabetic">
                {Number.isInteger(point.v) ? String(point.v) : point.v.toFixed(1)}
              </text>
              <circle cx={point.x} cy={point.y} r="4" fill="#cf1f1f" stroke="#ffffff" strokeWidth="1" />
              {point.fatigueLevel !== null && (
                <text x={point.x} y={point.y + 16} fill="#cf1f1f" fontSize="10" textAnchor="middle" dominantBaseline="hanging">
                  {point.fatigueLevel}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
      {headerBelow}
    </>
  );
}

export default RecentResults;
