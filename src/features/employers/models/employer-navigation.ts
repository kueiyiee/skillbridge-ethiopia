import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  FileText,
  HelpCircle,
  Lock,
  Mail,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Clock,
  type LucideIcon,
} from 'lucide-react';

export type EmployerDashboardSection =
  | 'overview'
  | 'organization'
  | 'verification'
  | 'branding'
  | 'jobs'
  | 'applications'
  | 'discovery'
  | 'pipeline'
  | 'interviews'
  | 'document-verification'
  | 'documents'
  | 'analytics'
  | 'reports'
  | 'messages';

export type EmployerNavigationAction = 'organization-settings' | 'account-security' | 'help';

export interface EmployerNavigationItem {
  id: string;
  label: string;
  icon: LucideIcon;
  section?: EmployerDashboardSection;
  action?: EmployerNavigationAction;
  focusId?: string;
  disabledReason?: string;
}

export interface EmployerNavigationGroup {
  id: string;
  label: string;
  items: EmployerNavigationItem[];
}

export const employerNavigationGroups: EmployerNavigationGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [{ id: 'overview', label: 'Executive Dashboard', icon: Activity, section: 'overview' }],
  },
  {
    id: 'organisation',
    label: 'Organisation',
    items: [
      { id: 'organization', label: 'Organisation Profile', icon: Building2, section: 'organization' },
      { id: 'verification', label: 'Verification & Trust Centre', icon: ShieldCheck, section: 'verification', focusId: 'employer-verification-title' },
      { id: 'branding', label: 'Company Branding & Logo', icon: Building2, section: 'branding', focusId: 'employer-logo-title' },
      { id: 'organization-settings', label: 'Organisation Settings', icon: Settings, action: 'organization-settings' },
    ],
  },
  {
    id: 'recruitment',
    label: 'Recruitment',
    items: [
      { id: 'jobs', label: 'Job Management', icon: Briefcase, section: 'jobs' },
      { id: 'applications', label: 'Applications & Candidates', icon: Users, section: 'applications' },
      { id: 'discovery', label: 'Candidate Discovery', icon: Search, section: 'discovery' },
      { id: 'pipeline', label: 'Shortlisting & Recruitment Pipeline', icon: CheckCircle2, section: 'pipeline' },
      { id: 'interviews', label: 'Interviews & Assessments', icon: Clock, section: 'interviews' },
    ],
  },
  {
    id: 'documents-communication',
    label: 'Documents & Communication',
    items: [
      {
        id: 'document-centre',
        label: 'Document Centre',
        icon: FileText,
        section: 'documents',
      },
      { id: 'document-verification', label: 'Document Verification', icon: FileText, section: 'document-verification', focusId: 'employer-verification-title' },
      { id: 'messages', label: 'Messages & Notifications', icon: Mail, section: 'messages' },
    ],
  },
  {
    id: 'analytics-reporting',
    label: 'Analytics & Reporting',
    items: [
      { id: 'analytics', label: 'Recruitment Analytics', icon: BarChart3, section: 'analytics' },
      { id: 'reports', label: 'Reports & Exports', icon: FileText, section: 'reports' },
    ],
  },
  {
    id: 'account-support',
    label: 'Account & Support',
    items: [
      { id: 'account-security', label: 'Account & Security', icon: Lock, action: 'account-security' },
      { id: 'help', label: 'Help & Support', icon: HelpCircle, action: 'help' },
    ],
  },
];

export function resolveEmployerDashboardSection(value: string | null): EmployerDashboardSection {
  switch (value) {
    case 'overview':
    case 'organization':
    case 'verification':
    case 'branding':
    case 'jobs':
    case 'applications':
    case 'discovery':
    case 'pipeline':
    case 'interviews':
    case 'document-verification':
    case 'documents':
    case 'analytics':
    case 'reports':
    case 'messages':
      return value;
    default:
      return 'overview';
  }
}

export function findEmployerNavigationItem(section: EmployerDashboardSection): (EmployerNavigationItem & { groupLabel: string }) | undefined {
  for (const group of employerNavigationGroups) {
    const item = group.items.find((candidate) => candidate.section === section || (section === 'documents' && candidate.id === 'document-centre'));
    if (item) return { ...item, groupLabel: group.label };
  }
  return undefined;
}
