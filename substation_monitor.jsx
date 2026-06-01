import { useState, useEffect, useCallback } from "react";

const SHIFTS = [
  { id: "day", label: "Day Shift", time: "08:00 – 16:00", icon: "ti-sun", hours: ["0800","0900","1000","1100","1200","1300","1400","1500","1600"] },
  { id: "eve", label: "Evening Shift", time: "16:00 – 00:00", icon: "ti-moon", hours: ["1600","1700","1800","1900","2000","2100","2200","2300","2400"] },
  { id: "night", label: "Night Shift", time: "00:00 – 08:00", icon: "ti-stars", hours: ["0100","0200","0300","0400","0500","0600","0700","0800"] },
];

const ALL_HOURS = ["0100","0200","0300","0400","0500","0600","0700","0800","0900","1000","1100","1200","1300","1400","1500","1600","1700","1800","1900","2000","2100","2200","2300","2400"];

const FEEDERS = ["F1","F2","F3","F4"];
const PHASES = ["A","B","C"];

const todayStr = () => new Date().toISOString().split("T")[0];

function emptyHourRow() {
  return {
    oilTemp: "", windingTemp: "", oltcTap: "", secVoltage: "",
    ngcpVA: "", ngcpVB: "", ngcpVC: "",
    hourlyDemand: "", hourlyCapacitive: "", sendingVoltage: "",
    feederCurrent: { F1:{A:"",B:"",C:""}, F2:{A:"",B:"",C:""}, F3:{A:"",B:"",C:""}, F4:{A:"",B:"",C:""} },
    feederDemand: { F1:"", F2:"", F3:"", F4:"" },
    feederPF: { F1:"", F2:"", F3:"", F4:"" },
  };
}

function emptyDayData() {
  const rows = {};
  ALL_HOURS.forEach(h => { rows[h] = emptyHourRow(); });
  return {
    rows,
    remarks: { feederTripping: "", supplyTripping: "", generalObservation: "" },
  };
}

function loadData(date) {
  try { return JSON.parse(localStorage.getItem(`subs_${date}`)) || emptyDayData(); }
  catch { return emptyDayData(); }
}

function saveData(date, data) {
  try { localStorage.setItem(`subs_${date}`, JSON.stringify(data)); } catch {}
}

function calcUnbalance(a, b, c) {
  const vals = [parseFloat(a), parseFloat(b), parseFloat(c)].filter(v => !isNaN(v));
  if (vals.length < 3) return null;
  const avg = vals.reduce((s,v) => s+v, 0) / 3;
  if (avg === 0) return null;
  const maxDev = Math.max(...vals.map(v => Math.abs(v - avg)));
  return ((maxDev / avg) * 100).toFixed(1);
}

const STATUS_COLOR = {
  normal: { bg: "#e8f5e9", text: "#2e7d32", label: "Normal" },
  warning: { bg: "#fff8e1", text: "#f57f17", label: "Warning" },
  critical: { bg: "#ffebee", text: "#c62828", label: "Critical" },
};

function statusFromValue(val, warn, crit) {
  const v = parseFloat(val);
  if (isNaN(v)) return null;
  if (v >= crit) return "critical";
  if (v >= warn) return "warning";
  return "normal";
}

function Badge({ status }) {
  if (!status) return null;
  const s = STATUS_COLOR[status];
  return (
    <span style={{ background: s.bg, color: s.text, fontSize: 10, fontWeight: 600, padding: "2px 6px", borderRadius: 4, whiteSpace: "nowrap" }}>
      {s.label}
    </span>
  );
}

function StatCard({ label, value, unit, status, icon }) {
  const s = status ? STATUS_COLOR[status] : null;
  return (
    <div style={{
      background: s ? s.bg : "var(--color-background-secondary)",
      border: `1px solid ${s ? s.text + "44" : "var(--color-border-tertiary)"}`,
      borderRadius: 10, padding: "10px 12px", minWidth: 0,
    }}>
      <div style={{ fontSize: 11, color: s ? s.text : "var(--color-text-secondary)", marginBottom: 4, display: "flex", alignItems: "center", gap: 4 }}>
        {icon && <i className={`ti ${icon}`} aria-hidden style={{ fontSize: 13 }} />}
        {label}
      </div>
      <div style={{ fontSize: 20, fontWeight: 600, color: s ? s.text : "var(--color-text-primary)", lineHeight: 1.2 }}>
        {value !== "" && value !== undefined ? value : "—"}
        {unit && value !== "" && <span style={{ fontSize: 12, fontWeight: 400, marginLeft: 2 }}>{unit}</span>}
      </div>
    </div>
  );
}

function NumInput({ value, onChange, placeholder, small }) {
  return (
    <input
      type="number"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder || "—"}
      style={{
        width: "100%", border: "1px solid var(--color-border-tertiary)",
        borderRadius: 5, padding: small ? "3px 5px" : "5px 7px",
        fontSize: small ? 11 : 13, background: "var(--color-background-primary)",
        color: "var(--color-text-primary)", textAlign: "center", boxSizing: "border-box",
      }}
    />
  );
}

function TextArea({ value, onChange, placeholder }) {
  return (
    <textarea
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      rows={3}
      style={{
        width: "100%", border: "1px solid var(--color-border-tertiary)",
        borderRadius: 8, padding: "8px 10px", fontSize: 13, resize: "vertical",
        background: "var(--color-background-primary)", color: "var(--color-text-primary)",
        boxSizing: "border-box", fontFamily: "inherit",
      }}
    />
  );
}

function Dashboard({ data, date }) {
  const rows = data.rows;

  const allVals = (key) => ALL_HOURS.map(h => parseFloat(rows[h]?.[key])).filter(v => !isNaN(v));
  const maxVal = (key) => { const v = allVals(key); return v.length ? Math.max(...v).toFixed(1) : "—"; };
  const avgVal = (key) => { const v = allVals(key); return v.length ? (v.reduce((a,b)=>a+b,0)/v.length).toFixed(1) : "—"; };

  const maxOil = maxVal("oilTemp");
  const maxWind = maxVal("windingTemp");
  const maxDemand = maxVal("hourlyDemand");
  const avgPF = (() => {
    const all = [];
    FEEDERS.forEach(f => ALL_HOURS.forEach(h => { const v = parseFloat(rows[h]?.feederPF?.[f]); if (!isNaN(v)) all.push(v); }));
    return all.length ? (all.reduce((a,b)=>a+b,0)/all.length).toFixed(3) : "—";
  })();

  const unbalanceByHour = ALL_HOURS.map(h => {
    const r = rows[h];
    const ub = FEEDERS.map(f => calcUnbalance(r?.feederCurrent?.[f]?.A, r?.feederCurrent?.[f]?.B, r?.feederCurrent?.[f]?.C)).filter(v => v !== null);
    return ub.length ? Math.max(...ub.map(Number)).toFixed(1) : null;
  });
  const maxUnbalance = Math.max(...unbalanceByHour.filter(v => v !== null).map(Number));

  const oilStatus = statusFromValue(maxOil, 75, 85);
  const windStatus = statusFromValue(maxWind, 80, 90);
  const demandStatus = statusFromValue(maxDemand, 800, 950);
  const ubStatus = maxUnbalance > 10 ? "critical" : maxUnbalance > 5 ? "warning" : "normal";

  const demandData = ALL_HOURS.map(h => ({ h, v: parseFloat(rows[h]?.hourlyDemand) || 0 }));
  const maxD = Math.max(...demandData.map(d => d.v), 1);

  const feederMaxCurrents = FEEDERS.map(f => {
    const all = ALL_HOURS.map(h => {
      const a = parseFloat(rows[h]?.feederCurrent?.[f]?.A)||0;
      const b = parseFloat(rows[h]?.feederCurrent?.[f]?.B)||0;
      const c = parseFloat(rows[h]?.feederCurrent?.[f]?.C)||0;
      return Math.max(a,b,c);
    });
    return { f, max: Math.max(...all).toFixed(0) };
  });

  return (
    <div style={{ padding: "0 0 16px" }}>
      <div style={{ fontSize: 11, color: "var(--color-text-secondary)", marginBottom: 10 }}>
        Daily summary for {date}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, marginBottom: 16 }}>
        <StatCard label="Max Oil Temp" value={maxOil} unit="°C" status={oilStatus} icon="ti-thermometer" />
        <StatCard label="Max Winding Temp" value={maxWind} unit="°C" status={windStatus} icon="ti-thermometer-plus" />
        <StatCard label="Max Demand" value={maxDemand} unit="kW" status={demandStatus} icon="ti-bolt" />
        <StatCard label="Max Unbalance" value={isFinite(maxUnbalance) ? maxUnbalance.toFixed(1) : "—"} unit="%" status={isFinite(maxUnbalance) ? ubStatus : null} icon="ti-wave-sine" />
        <StatCard label="Avg Power Factor" value={avgPF} icon="ti-chart-line" />
        <StatCard label="Avg Demand" value={avgVal("hourlyDemand")} unit="kW" icon="ti-activity" />
      </div>

      <div style={{ background: "var(--color-background-secondary)", borderRadius: 10, padding: "12px", marginBottom: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 10, color: "var(--color-text-primary)" }}>
          <i className="ti ti-chart-bar" aria-hidden style={{ marginRight: 6 }} />Hourly demand (kW)
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 70 }}>
          {demandData.map(({ h, v }) => (
            <div key={h} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{
                width: "100%", background: v > 0 ? "#1565c0" : "var(--color-border-tertiary)",
                borderRadius: "3px 3px 0 0", height: `${Math.round((v / maxD) * 60)}px`,
                minHeight: v > 0 ? 2 : 0, transition: "height 0.3s",
              }} title={`${h}: ${v} kW`} />
              <div style={{ fontSize: 7, color: "var(--color-text-secondary)", marginTop: 2, transform: "rotate(-45deg)", transformOrigin: "top left", whiteSpace: "nowrap" }}>
                {h.slice(0,2)}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ background: "var(--color-background-secondary)", borderRadius: 10, padding: "12px", marginBottom: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 10, color: "var(--color-text-primary)" }}>
          <i className="ti ti-plug" aria-hidden style={{ marginRight: 6 }} />Feeder peak current (A)
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
          {feederMaxCurrents.map(({ f, max }) => {
            const pct = Math.min(100, (max / 400) * 100);
            const color = pct > 90 ? "#c62828" : pct > 70 ? "#f57f17" : "#2e7d32";
            return (
              <div key={f}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 3 }}>
                  <span style={{ color: "var(--color-text-secondary)" }}>Feeder {f.slice(1)}</span>
                  <span style={{ fontWeight: 500, color: "var(--color-text-primary)" }}>{max} A</span>
                </div>
                <div style={{ height: 6, background: "var(--color-border-tertiary)", borderRadius: 3 }}>
                  <div style={{ height: 6, background: color, borderRadius: 3, width: `${pct}%`, transition: "width 0.4s" }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ background: "var(--color-background-secondary)", borderRadius: 10, padding: "12px" }}>
        <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 8, color: "var(--color-text-primary)" }}>
          <i className="ti ti-notes" aria-hidden style={{ marginRight: 6 }} />Shift remarks
        </div>
        {data.remarks.feederTripping && (
          <div style={{ marginBottom: 6 }}>
            <span style={{ fontSize: 10, color: "#c62828", fontWeight: 600 }}>FEEDER TRIPPING</span>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--color-text-primary)" }}>{data.remarks.feederTripping}</p>
          </div>
        )}
        {data.remarks.supplyTripping && (
          <div style={{ marginBottom: 6 }}>
            <span style={{ fontSize: 10, color: "#f57f17", fontWeight: 600 }}>SUPPLY TRIPPING</span>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--color-text-primary)" }}>{data.remarks.supplyTripping}</p>
          </div>
        )}
        {data.remarks.generalObservation && (
          <div>
            <span style={{ fontSize: 10, color: "#1565c0", fontWeight: 600 }}>GENERAL OBSERVATION</span>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--color-text-primary)" }}>{data.remarks.generalObservation}</p>
          </div>
        )}
        {!data.remarks.feederTripping && !data.remarks.supplyTripping && !data.remarks.generalObservation && (
          <p style={{ fontSize: 12, color: "var(--color-text-secondary)", margin: 0 }}>No remarks recorded.</p>
        )}
      </div>
    </div>
  );
}

function HourEntry({ hour, row, onChange }) {
  const update = useCallback((field, val) => {
    onChange({ ...row, [field]: val });
  }, [row, onChange]);

  const updateFeederCurrent = useCallback((feeder, phase, val) => {
    onChange({
      ...row,
      feederCurrent: { ...row.feederCurrent, [feeder]: { ...row.feederCurrent[feeder], [phase]: val } },
    });
  }, [row, onChange]);

  const updateFeederField = useCallback((field, feeder, val) => {
    onChange({ ...row, [field]: { ...row[field], [feeder]: val } });
  }, [row, onChange]);

  const ubWarnings = FEEDERS.map(f => {
    const ub = calcUnbalance(row.feederCurrent[f].A, row.feederCurrent[f].B, row.feederCurrent[f].C);
    return { f, ub };
  }).filter(x => x.ub !== null && parseFloat(x.ub) > 5);

  return (
    <div style={{ border: "1px solid var(--color-border-tertiary)", borderRadius: 10, marginBottom: 10, overflow: "hidden" }}>
      <div style={{ background: "#1565c0", color: "#fff", padding: "7px 12px", fontSize: 13, fontWeight: 600, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span><i className="ti ti-clock" aria-hidden style={{ marginRight: 6 }} />{hour}</span>
        {ubWarnings.length > 0 && (
          <span style={{ fontSize: 10, background: "#ffcc00", color: "#333", padding: "2px 7px", borderRadius: 4 }}>
            <i className="ti ti-alert-triangle" aria-hidden style={{ fontSize: 11, marginRight: 3 }} />
            Unbalance detected
          </span>
        )}
      </div>

      <div style={{ padding: "10px 12px" }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-secondary)", marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>
          Power Transformer
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6, marginBottom: 10 }}>
          {[["Oil Temp (°C)", "oilTemp"], ["Winding Temp (°C)", "windingTemp"], ["OLTC Tap", "oltcTap"], ["Sec Voltage (kV)", "secVoltage"]].map(([label, field]) => (
            <div key={field}>
              <div style={{ fontSize: 10, color: "var(--color-text-secondary)", marginBottom: 2 }}>{label}</div>
              <NumInput value={row[field]} onChange={v => update(field, v)} />
            </div>
          ))}
        </div>

        <div style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-secondary)", marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>
          NGCP Revenue Meter
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 5, marginBottom: 10 }}>
          {[["V Phase A", "ngcpVA"], ["V Phase B", "ngcpVB"], ["V Phase C", "ngcpVC"]].map(([label, field]) => (
            <div key={field}>
              <div style={{ fontSize: 9, color: "var(--color-text-secondary)", marginBottom: 2 }}>{label}</div>
              <NumInput value={row[field]} onChange={v => update(field, v)} small />
            </div>
          ))}
          {[["Demand (kW)", "hourlyDemand"], ["Capacitive (kVAR)", "hourlyCapacitive"], ["Sending V", "sendingVoltage"]].map(([label, field]) => (
            <div key={field}>
              <div style={{ fontSize: 9, color: "var(--color-text-secondary)", marginBottom: 2 }}>{label}</div>
              <NumInput value={row[field]} onChange={v => update(field, v)} small />
            </div>
          ))}
        </div>

        <div style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-secondary)", marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>
          Feeder Metering
        </div>
        {FEEDERS.map(f => {
          const ub = calcUnbalance(row.feederCurrent[f].A, row.feederCurrent[f].B, row.feederCurrent[f].C);
          const ubNum = parseFloat(ub);
          const ubColor = !ub ? "var(--color-text-secondary)" : ubNum > 10 ? "#c62828" : ubNum > 5 ? "#f57f17" : "#2e7d32";
          return (
            <div key={f} style={{ marginBottom: 8, padding: "6px 8px", background: "var(--color-background-secondary)", borderRadius: 7 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-primary)" }}>Feeder {f.slice(1)}</span>
                {ub && <span style={{ fontSize: 10, color: ubColor }}>UB: {ub}%</span>}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4, marginBottom: 5 }}>
                {PHASES.map(p => (
                  <div key={p}>
                    <div style={{ fontSize: 9, color: "var(--color-text-secondary)", marginBottom: 2 }}>I{p} (A)</div>
                    <NumInput value={row.feederCurrent[f][p]} onChange={v => updateFeederCurrent(f, p, v)} small />
                  </div>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                <div>
                  <div style={{ fontSize: 9, color: "var(--color-text-secondary)", marginBottom: 2 }}>Demand (kW)</div>
                  <NumInput value={row.feederDemand[f]} onChange={v => updateFeederField("feederDemand", f, v)} small />
                </div>
                <div>
                  <div style={{ fontSize: 9, color: "var(--color-text-secondary)", marginBottom: 2 }}>Power Factor</div>
                  <NumInput value={row.feederPF[f]} onChange={v => updateFeederField("feederPF", f, v)} small />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RemarksTab({ remarks, onChange }) {
  const update = (field, val) => onChange({ ...remarks, [field]: val });
  return (
    <div style={{ padding: "0 0 16px" }}>
      <div style={{ border: "1px solid #ffcdd2", borderRadius: 10, marginBottom: 12, overflow: "hidden" }}>
        <div style={{ background: "#c62828", color: "#fff", padding: "8px 14px", fontSize: 13, fontWeight: 600 }}>
          <i className="ti ti-alert-octagon" aria-hidden style={{ marginRight: 6 }} />Feeder Tripping
        </div>
        <div style={{ padding: 12 }}>
          <TextArea value={remarks.feederTripping} onChange={v => update("feederTripping", v)}
            placeholder="Record feeder tripping events, time, circuit breaker, cause..." />
        </div>
      </div>
      <div style={{ border: "1px solid #ffe0b2", borderRadius: 10, marginBottom: 12, overflow: "hidden" }}>
        <div style={{ background: "#e65100", color: "#fff", padding: "8px 14px", fontSize: 13, fontWeight: 600 }}>
          <i className="ti ti-plug-x" aria-hidden style={{ marginRight: 6 }} />Supply Tripping
        </div>
        <div style={{ padding: 12 }}>
          <TextArea value={remarks.supplyTripping} onChange={v => update("supplyTripping", v)}
            placeholder="Record supply interruption, source, restoration time..." />
        </div>
      </div>
      <div style={{ border: "1px solid #bbdefb", borderRadius: 10, overflow: "hidden" }}>
        <div style={{ background: "#1565c0", color: "#fff", padding: "8px 14px", fontSize: 13, fontWeight: 600 }}>
          <i className="ti ti-clipboard-text" aria-hidden style={{ marginRight: 6 }} />General Observations
        </div>
        <div style={{ padding: 12 }}>
          <TextArea value={remarks.generalObservation} onChange={v => update("generalObservation", v)}
            placeholder="Substation general observations, maintenance notes, abnormal conditions..." />
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [date, setDate] = useState(todayStr());
  const [data, setData] = useState(() => loadData(todayStr()));
  const [activeTab, setActiveTab] = useState("dashboard");
  const [activeShift, setActiveShift] = useState("day");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setData(loadData(date));
  }, [date]);

  const updateRow = useCallback((hour, row) => {
    setData(prev => {
      const next = { ...prev, rows: { ...prev.rows, [hour]: row } };
      return next;
    });
    setSaved(false);
  }, []);

  const updateRemarks = useCallback((remarks) => {
    setData(prev => ({ ...prev, remarks }));
    setSaved(false);
  }, []);

  const handleSave = () => {
    saveData(date, data);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const currentShift = SHIFTS.find(s => s.id === activeShift);
  const shiftHours = currentShift.hours;

  const tabs = [
    { id: "dashboard", label: "Dashboard", icon: "ti-layout-dashboard" },
    { id: "data", label: "Data Entry", icon: "ti-pencil" },
    { id: "remarks", label: "Remarks", icon: "ti-notes" },
  ];

  return (
    <div style={{ fontFamily: "var(--font-sans)", maxWidth: 480, margin: "0 auto", background: "var(--color-background-tertiary)", minHeight: "100vh" }}>
      <h2 className="sr-only">Substation Daily Monitoring System</h2>

      {/* Header */}
      <div style={{ background: "#0d47a1", color: "#fff", padding: "12px 16px 10px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 11, opacity: 0.75, marginBottom: 2 }}>
              <i className="ti ti-building-factory" aria-hidden style={{ marginRight: 4 }} />Substation Monitor
            </div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>Daily Log System</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 6, color: "#fff", padding: "4px 8px", fontSize: 12, outline: "none" }}
            />
          </div>
        </div>

        {/* Shift selector — only show in data tab */}
        {activeTab === "data" && (
          <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
            {SHIFTS.map(s => (
              <button key={s.id} onClick={() => setActiveShift(s.id)}
                style={{
                  flex: 1, background: activeShift === s.id ? "rgba(255,255,255,0.25)" : "rgba(255,255,255,0.1)",
                  border: `1px solid ${activeShift === s.id ? "rgba(255,255,255,0.6)" : "rgba(255,255,255,0.2)"}`,
                  borderRadius: 7, color: "#fff", padding: "5px 4px", cursor: "pointer", fontSize: 9, fontWeight: activeShift === s.id ? 600 : 400,
                }}>
                <i className={`ti ${s.icon}`} aria-hidden style={{ fontSize: 12, display: "block", marginBottom: 2 }} />
                {s.label.split(" ")[0]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tab bar */}
      <div style={{ display: "flex", background: "#fff", borderBottom: "1px solid var(--color-border-tertiary)", position: "sticky", top: 0, zIndex: 10 }}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            style={{
              flex: 1, padding: "10px 4px 8px", border: "none", background: "none", cursor: "pointer",
              borderBottom: activeTab === t.id ? "2px solid #1565c0" : "2px solid transparent",
              color: activeTab === t.id ? "#1565c0" : "var(--color-text-secondary)", fontSize: 11, fontWeight: activeTab === t.id ? 600 : 400,
            }}>
            <i className={`ti ${t.icon}`} aria-hidden style={{ fontSize: 18, display: "block" }} />
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding: "12px 14px 80px" }}>
        {activeTab === "dashboard" && <Dashboard data={data} date={date} />}

        {activeTab === "data" && (
          <div>
            <div style={{ fontSize: 11, color: "var(--color-text-secondary)", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
              <i className={`ti ${currentShift.icon}`} aria-hidden />
              {currentShift.label} — {currentShift.time}
            </div>
            {shiftHours.map(hour => (
              <HourEntry key={hour} hour={hour} row={data.rows[hour]} onChange={row => updateRow(hour, row)} />
            ))}
          </div>
        )}

        {activeTab === "remarks" && <RemarksTab remarks={data.remarks} onChange={updateRemarks} />}
      </div>

      {/* Save button */}
      <div style={{ position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: 480, padding: "10px 14px", background: "var(--color-background-primary)", borderTop: "1px solid var(--color-border-tertiary)", zIndex: 20 }}>
        <button onClick={handleSave}
          style={{
            width: "100%", background: saved ? "#2e7d32" : "#1565c0", color: "#fff",
            border: "none", borderRadius: 10, padding: "13px", fontSize: 14, fontWeight: 600, cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8, transition: "background 0.3s",
          }}>
          <i className={`ti ${saved ? "ti-circle-check" : "ti-device-floppy"}`} aria-hidden style={{ fontSize: 18 }} />
          {saved ? "Saved Successfully" : "Save Daily Log"}
        </button>
      </div>
    </div>
  );
}
