/**
 * ARC Central Theme Configuration
 * Adjust base surfaces, text hierarchy, accents, radii, and glass levels from one place.
 * Runtime styles consume CSS custom properties defined in globals.css so changing values
 * here or in :root updates the entire platform consistently.
 */
export const ARC_THEME = {
  base: {
    obsidian: "#242321",
    charcoal: "#2B2928",
    smokedGraphite: "#35312F",
    elevatedTaupe: "#423B38",
    warmStone: "#514945",
  },
  text: {
    primary: "#F1ECE7",
    secondary: "#C0B8B2",
    muted: "#938B85",
    disabled: "#6E6762",
  },
  accents: {
    champagne: "#C9B8A7",
    lavender: "#B8A5DB",
    rose: "#D8A5B8",
    peach: "#E8BFA9",
    sage: "#A7B6A0",
    ivory: "#E8E2DC",
  },
  gradients: {
    primarySoft: "linear-gradient(135deg, #E8BFA9 0%, #C6B3E5 52%, #D8A5B8 100%)",
    secondarySoft: "linear-gradient(135deg, #B8A5DB 0%, #E8BFA9 100%)",
    neutralSurface: "linear-gradient(160deg, #514945 0%, #35312F 50%, #242321 100%)",
  },
  radii: {
    small: "12px",
    button: "16px",
    panel: "24px",
    workspace: "28px",
    pill: "9999px",
  },
  agentAccents: {
    "Executive Agent": "#C9B8A7",
    "Research Agent": "#B8A5DB",
    "Business Agent": "#E8E2DC",
    "Finance Agent": "#A7B6A0",
    "Marketing Agent": "#D8A5B8",
    "Automation Agent": "#E8BFA9",
  },
} as const;

export const ARC_PLANS = {
  free: {
    name: "Free",
    priceMonthly: "₹0",
    tagline: "Explore autonomous execution, custom agents, and testing with BYOK.",
    limits: {
      maxProjects: 3,
      maxAssistants: 3,
      maxKnowledgeFiles: 10,
      monthlyRequests: 500,
      maxTestCasesPerSuite: 25,
    },
  },
  pro: {
    name: "Pro",
    priceMonthly: "₹1,499",
    tagline: "Larger evaluation campaigns, Model Arena, and Quality Passports.",
    limits: {
      maxProjects: 20,
      maxAssistants: 25,
      maxKnowledgeFiles: 100,
      monthlyRequests: 10000,
      maxTestCasesPerSuite: 250,
    },
  },
  team: {
    name: "Team",
    priceMonthly: "₹4,999",
    tagline: "Shared workspaces, role-based access, and collaborative QA.",
    limits: {
      maxProjects: 100,
      maxAssistants: 100,
      maxKnowledgeFiles: 500,
      monthlyRequests: 50000,
      maxTestCasesPerSuite: 1000,
    },
  },
  enterprise: {
    name: "Enterprise",
    priceMonthly: "Custom",
    tagline: "Dedicated policies, custom deployment controls, and enterprise SLAs.",
    limits: {
      maxProjects: -1,
      maxAssistants: -1,
      maxKnowledgeFiles: -1,
      monthlyRequests: -1,
      maxTestCasesPerSuite: -1,
    },
  },
} as const;
