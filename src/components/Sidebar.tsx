import {
  ChevronsUpDown,
  Clock,
  Clapperboard,
  FileText,
  Folder,
  Home,
  Mic,
  Search,
  Settings,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import type { StudioSection } from '../lib/timeline';

interface SidebarProps {
  activeSection: StudioSection;
  onSelectSection: (section: StudioSection) => void;
  workspace: string;
  onChangeWorkspace: (workspace: string) => void;
  projectCount: number;
  activeJobCount: number;
  activeModel: string;
  storageUsedGb: number;
  storageLimitGb: number;
}

const WORKSPACES = [
  'Personal Studio • V2',
  'Commercial Lab • V2',
  'Sci-Fi Monograph • V2',
];

export function Sidebar({
  activeSection,
  onSelectSection,
  workspace,
  onChangeWorkspace,
  projectCount,
  activeJobCount,
  activeModel,
  storageUsedGb,
  storageLimitGb,
}: SidebarProps) {
  const [wsOpen, setWsOpen] = useState(false);
  const storagePercent = Math.min(100, Math.round((storageUsedGb / storageLimitGb) * 100));

  const navItems: Array<{
    id: StudioSection;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'projects', label: `My Projects (${projectCount})`, icon: Folder },
    { id: 'audio-to-video', label: 'Audio to Video', icon: Sparkles },
    { id: 'research', label: 'AI Research', icon: Search },
    { id: 'script', label: 'Script Studio', icon: FileText },
    { id: 'voice', label: 'Voice Studio', icon: Mic },
    { id: 'editor', label: 'Scene Editor', icon: Clapperboard },
    {
      id: 'queue',
      label: activeJobCount > 0 ? `Render Queue (${activeJobCount})` : 'Render Queue',
      icon: Clock,
    },
    { id: 'exports', label: 'Exports', icon: Upload },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="w-[180px] shrink-0 bg-[#131419] border-r border-[#292A32] flex flex-col justify-between select-none h-full">
      <div>
        {/* Brand Header */}
        <div className="h-[46px] px-3.5 flex items-center gap-2 border-b border-[#292A32]">
          <div className="w-6 h-6 rounded-md bg-[#8E55F6] flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              className="w-3.5 h-3.5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 5h7a4 4 0 0 1 0 8H6z" />
              <path d="M6 13v6" />
              <path d="M12 13l5 6" />
            </svg>
          </div>
          <span className="text-[13.5px] font-bold tracking-tight text-white whitespace-nowrap">
            RICKS CLIPS
          </span>
        </div>

        {/* Workspace Selector */}
        <div className="px-2.5 pt-2.5 pb-2 relative">
          <button
            type="button"
            onClick={() => setWsOpen((v) => !v)}
            aria-expanded={wsOpen}
            aria-label="Select workspace"
            className="w-full h-[30px] px-2 rounded-md bg-[#1A1B22] hover:bg-[#20212A] border border-[#292A32] flex items-center justify-between gap-1 text-[11px] text-[#E5E7EB] transition-colors"
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <UserCheck className="w-3.5 h-3.5 text-[#8B8E98] shrink-0" />
              <span className="truncate">{workspace}</span>
            </span>
            <ChevronsUpDown className="w-3 h-3 text-[#6B6E78] shrink-0" />
          </button>

          {wsOpen && (
            <div
              role="menu"
              className="absolute left-2.5 right-2.5 top-[58px] z-40 bg-[#1B1C24] border border-[#2E303C] rounded-md py-1 shadow-xl"
            >
              {WORKSPACES.map((ws) => (
                <button
                  key={ws}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onChangeWorkspace(ws);
                    setWsOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 text-[11px] transition-colors ${
                    ws === workspace
                      ? 'bg-[#9560F5]/15 text-white font-medium'
                      : 'text-[#9CA3AF] hover:bg-[#232530] hover:text-white'
                  }`}
                >
                  {ws}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Studio navigation" className="px-2 py-1 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`w-full h-[32px] px-2.5 rounded-md flex items-center justify-between text-[12px] transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#9560F5]/14 text-white font-medium border border-[#9560F5]/25'
                    : 'text-[#9CA3AF] hover:text-[#E5E7EB] hover:bg-[#1B1C23] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-[#A57AFF]' : 'text-[#767985]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {isActive && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#9560F5] shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Model Indicator, Storage & User Profile */}
      <div className="pt-2">
        <div className="mx-2.5 mb-2.5 p-2.5 rounded-md bg-[#191A21] border border-[#272832]">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#E5E7EB]">
            <Sparkles className="w-3.5 h-3.5 text-[#9560F5] shrink-0" />
            <span className="truncate">{activeModel}</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#262732] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#9560F5] transition-all duration-300"
              style={{ width: `${storagePercent}%` }}
            />
          </div>
          <div className="mt-1.5 text-[10.5px] text-[#8B8E98] font-mono-tabular">
            {storageUsedGb.toFixed(1)} GB / {storageLimitGb} GB
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectSection('settings')}
          className="w-full h-[44px] px-3 border-t border-[#292A32] flex items-center gap-2 hover:bg-[#191A21] transition-colors text-left"
        >
          <img
            src="/assets/aistudio/image_f961548f.png"
            alt="Rick Sanchez avatar"
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-full object-cover border border-[#2F313C] shrink-0 bg-[#232530]"
          />
          <span className="text-[11.5px] text-[#E5E7EB] font-medium truncate">
            Rick Sanchez <span className="text-[#6B6E78]">•</span>{' '}
            <span className="text-[#9CA3AF] font-normal">Pro</span>
          </span>
        </button>
      </div>
    </aside>
  );
}
