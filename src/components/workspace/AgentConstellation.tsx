"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ARC_THEME } from "@/lib/design/tokens";

const SPECIALISTS = [
  { id: "Research Agent", angleDeg: -90, role: "Source retrieval & synthesis", accent: ARC_THEME.accents.lavender },
  { id: "Business Agent", angleDeg: -18, role: "Strategy & competitive analysis", accent: ARC_THEME.accents.ivory },
  { id: "Finance Agent", angleDeg: 54, role: "Pricing, margins & economics", accent: ARC_THEME.accents.sage },
  { id: "Marketing Agent", angleDeg: 126, role: "Positioning & go-to-market", accent: ARC_THEME.accents.rose },
  { id: "Automation Agent", angleDeg: 198, role: "Workflows & API execution", accent: ARC_THEME.accents.peach },
];

export function AgentConstellation({
  assignedAgents,
  isRunning,
}: {
  assignedAgents: string[];
  isRunning: boolean;
}) {
  const [selectedAgent, setSelectedAgent] = useState<string>("Executive Agent");
  const cx = 180;
  const cy = 140;
  const radius = 104;

  const isExecActive = assignedAgents.includes("Executive Agent") || isRunning;
  const selectedSpec = SPECIALISTS.find((s) => s.id === selectedAgent);

  return (
    <div className="arc-glass-2 rounded-[24px] p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-medium text-[var(--arc-text-muted)]">
            Agent Topology
          </span>
          <h3 className="text-sm font-medium text-[var(--arc-text-primary)]">
            Spatial Specialist Coordination
          </h3>
        </div>
        <span className="rounded-full border border-[var(--arc-border)] bg-[rgba(36,35,33,0.65)] px-3 py-1 text-[11px] text-[var(--arc-text-secondary)]">
          {isRunning
            ? "Executing"
            : assignedAgents.length > 0
            ? `${assignedAgents.length} assigned`
            : "Standby"}
        </span>
      </div>

      <div className="grid items-center gap-5 lg:grid-cols-12">
        <div className="flex justify-center lg:col-span-6">
          <svg
            viewBox="0 0 360 280"
            className="h-[235px] w-full max-w-[360px]"
            role="img"
            aria-label="ARC Spatial Agent Constellation"
          >
            {SPECIALISTS.map((sp) => {
              const rad = (sp.angleDeg * Math.PI) / 180;
              const x = cx + radius * Math.cos(rad);
              const y = cy + radius * Math.sin(rad);
              const active = assignedAgents.includes(sp.id);
              return (
                <line
                  key={sp.id}
                  x1={cx}
                  y1={cy}
                  x2={x}
                  y2={y}
                  stroke={active ? sp.accent : "rgba(232,226,220,0.12)"}
                  strokeOpacity={active ? 0.65 : 1}
                  strokeWidth={active ? 1.4 : 1}
                  strokeDasharray={active ? undefined : "3 4"}
                />
              );
            })}

            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="rgba(232,226,220,0.06)"
              strokeWidth="1"
            />

            {/* Executive Coordinator */}
            <g onClick={() => setSelectedAgent("Executive Agent")} className="cursor-pointer">
              {isExecActive && (
                <circle cx={cx} cy={cy} r={34} fill="rgba(201,184,167,0.12)" />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={24}
                fill="#35312F"
                stroke={isExecActive ? ARC_THEME.accents.champagne : "rgba(232,226,220,0.22)"}
                strokeWidth="1.5"
              />
              <text
                x={cx}
                y={cy + 3}
                textAnchor="middle"
                fill="#F1ECE7"
                fontSize="9.5"
                fontWeight="500"
              >
                Executive
              </text>
            </g>

            {/* Specialist Nodes */}
            {SPECIALISTS.map((sp) => {
              const rad = (sp.angleDeg * Math.PI) / 180;
              const x = cx + radius * Math.cos(rad);
              const y = cy + radius * Math.sin(rad);
              const active = assignedAgents.includes(sp.id);
              const isSelected = selectedAgent === sp.id;
              return (
                <g
                  key={sp.id}
                  onClick={() => setSelectedAgent(sp.id)}
                  className="cursor-pointer"
                >
                  {active && (
                    <motion.circle
                      cx={x}
                      cy={y}
                      r={24}
                      fill={sp.accent}
                      fillOpacity={0.14}
                      animate={isRunning ? { opacity: [0.35, 0.85, 0.35] } : { opacity: 0.5 }}
                      transition={{ duration: 2.2, repeat: Infinity }}
                    />
                  )}
                  <circle
                    cx={x}
                    cy={y}
                    r={17}
                    fill={active ? "#423B38" : "#2B2928"}
                    stroke={
                      isSelected
                        ? "#F1ECE7"
                        : active
                        ? sp.accent
                        : "rgba(232,226,220,0.16)"
                    }
                    strokeWidth={isSelected ? 1.8 : 1.2}
                  />
                  <circle cx={x} cy={y} r={3.5} fill={active ? sp.accent : "#938B85"} />
                  <text
                    x={x}
                    y={y + 29}
                    textAnchor="middle"
                    fill={active ? "#F1ECE7" : "#938B85"}
                    fontSize="9"
                  >
                    {sp.id.replace(" Agent", "")}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selectable Agent Tiles */}
        <div className="space-y-3 lg:col-span-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              { id: "Executive Agent", accent: ARC_THEME.accents.champagne },
              ...SPECIALISTS.map((s) => ({ id: s.id, accent: s.accent })),
            ].map((item) => {
              const active = assignedAgents.includes(item.id);
              const selected = selectedAgent === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedAgent(item.id)}
                  className={`rounded-2xl border p-3 text-left transition-all duration-200 ${
                    selected
                      ? "border-[rgba(232,226,220,0.28)] bg-[rgba(66,59,56,0.75)]"
                      : "border-[var(--arc-border-soft)] bg-[rgba(43,41,40,0.5)] hover:bg-[rgba(66,59,56,0.45)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: active ? item.accent : "#6E6762" }}
                    />
                    <span className="text-[10px] text-[var(--arc-text-muted)]">
                      {active ? "Active" : "Idle"}
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-medium text-[var(--arc-text-primary)]">
                    {item.id.replace(" Agent", "")}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[var(--arc-border-soft)] bg-[rgba(36,35,33,0.55)] p-3.5">
            <div
              className="text-[11px] font-medium"
              style={{
                color: selectedSpec?.accent ?? ARC_THEME.accents.champagne,
              }}
            >
              {assignedAgents.includes(selectedAgent) ? "Assigned to Task" : "Standby"}
            </div>
            <div className="mt-0.5 text-sm font-medium text-[var(--arc-text-primary)]">
              {selectedAgent}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--arc-text-muted)]">
              {selectedAgent === "Executive Agent"
                ? "Decomposes objectives into structured execution stages, routes knowledge lookups, and synthesises final deliverables."
                : selectedSpec?.role}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
