import {
  Bell,
  ChevronDown,
  Download,
  Play,
  Search,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  NotificationItem,
  ProjectSummary,
  Scene,
  StudioJob,
  StudioSection,
} from '../lib/timeline';

interface TopBarProps {
  projectTitle: string;
  isDemoProject?: boolean;
  projects: ProjectSummary[];
  onSwitchProject: (projectId: string) => void;
  activeSection: StudioSection;
  onSelectSection: (section: StudioSection) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  matchingScenes: Scene[];
  onJumpToScene: (sceneId: string) => void;
  activeJob?: StudioJob;
  activeAgentLabel?: string;
  onOpenExportModal: () => void;
  onTriggerRender: () => void;
  isRenderingRequest: boolean;
  notifications: NotificationItem[];
  onMarkNotificationsRead: () => void;
}

const SECONDARY_TABS: Array<{ id: StudioSection; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'audio-to-video', label: 'Audio → Video' },
  { id: 'research', label: 'AI Research' },
  { id: 'script', label: 'Script Studio' },
  { id: 'voice', label: 'Voice Studio' },
  { id: 'editor', label: 'Scene Editor' },
  { id: 'queue', label: 'Render Queue' },
  { id: 'exports', label: 'Exports' },
];

const SECTION_TITLES: Record<StudioSection, string> = {
  overview: 'Overview',
  projects: 'My Projects',
  'audio-to-video': 'Audio to Video',
  research: 'AI Research',
  script: 'Script Studio',
  voice: 'Voice Studio',
  editor: 'Scene Editor',
  queue: 'Render Queue',
  exports: 'Exports',
  settings: 'Settings',
};

export function TopBar({
  projectTitle,
  isDemoProject,
  projects,
  onSwitchProject,
  activeSection,
  onSelectSection,
  searchQuery,
  onSearchChange,
  matchingScenes,
  onJumpToScene,
  activeJob,
  activeAgentLabel,
  onOpenExportModal,
  onTriggerRender,
  isRenderingRequest,
  notifications,
  onMarkNotificationsRead,
}: TopBarProps) {
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <header className="shrink-0 bg-[#131419] select-none">
      {/* Top Application Bar */}
      <div className="h-[46px] px-3.5 border-b border-[#292A32] flex items-center justify-between gap-2.5">
        {/* Left: Breadcrumbs */}
        <div className="flex items-center gap-1.5 text-[12px] min-w-0 relative shrink">
          <button
            type="button"
            onClick={() => onSelectSection('projects')}
            className="text-[#8B8E98] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            My Projects
          </button>
          <span className="text-[#4B4E5A] shrink-0" aria-hidden="true">
            /
          </span>
          <button
            type="button"
            onClick={() => setProjectPickerOpen((v) => !v)}
            className="text-[#9CA3AF] hover:text-white transition-colors flex items-center gap-1 min-w-0 whitespace-nowrap"
            title="Switch active project"
          >
            <span className="truncate">{projectTitle}</span>
            {isDemoProject && (
              <span className="px-1.5 py-0.5 rounded bg-[#232530] text-[9.5px] text-[#9CA3AF] border border-[#323442]">
                Demo
              </span>
            )}
            <ChevronDown className="w-3 h-3 text-[#6B6E78] shrink-0" />
          </button>
          <span className="text-[#4B4E5A] shrink-0" aria-hidden="true">
            /
          </span>
          <span className="text-white font-medium whitespace-nowrap shrink-0">
            {SECTION_TITLES[activeSection]}
          </span>

          {projectPickerOpen && (
            <div className="absolute left-20 top-8 z-50 w-[260px] max-h-[280px] overflow-y-auto bg-[#1B1C24] border border-[#2E303C] rounded-md py-1 shadow-2xl">
              <div className="px-3 py-1.5 text-[10.5px] font-medium text-[#8B8E98] border-b border-[#292A32]">
                Switch Studio Project
              </div>
              {projects.slice(0, 10).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSwitchProject(p.id);
                    setProjectPickerOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-[12px] flex items-center justify-between gap-2 transition-colors ${
                    p.title === projectTitle
                      ? 'bg-[#9560F5]/15 text-white font-medium'
                      : 'text-[#D1D5DB] hover:bg-[#232530]'
                  }`}
                >
                  <span className="truncate">{p.title}</span>
                  <span className="text-[10px] text-[#8B8E98] shrink-0">
                    {p.sceneCount} scenes
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Center: Search Field */}
        <div className="relative w-[155px] xl:w-[215px] shrink-0">
          <Search className="w-3.5 h-3.5 text-[#6B6E78] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
            placeholder="Search"
            aria-label="Search scenes, prompts, or narration"
            className="w-full h-[29px] pl-8 pr-7 rounded-md bg-[#1B1C23] border border-[#292A32] focus:border-[#9560F5] focus:outline-none text-[12px] text-[#F3F4F6] placeholder-[#6B6E78]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6B6E78] hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          )}

          {searchFocused && searchQuery.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-9 z-50 bg-[#1B1C24] border border-[#2E303C] rounded-md py-1 shadow-2xl">
              {matchingScenes.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-[#8B8E98]">
                  No scenes match "{searchQuery}"
                </div>
              ) : (
                matchingScenes.map((scene) => (
                  <button
                    key={scene.id}
                    type="button"
                    onMouseDown={() => {
                      onJumpToScene(scene.id);
                      onSelectSection('editor');
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#242632] flex items-center justify-between gap-2"
                  >
                    <span className="text-[11.5px] text-white truncate">
                      Scene {scene.number}: {scene.title}
                    </span>
                    <span className="text-[10px] text-[#9560F5] font-mono-tabular shrink-0">
                      00:{String(scene.startSec).padStart(2, '0')}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right: AI Agent Status + Export Video + Render + Notifications + Avatar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onSelectSection('queue')}
            title="View active jobs in Render Queue"
            className="h-[29px] px-3 rounded-full bg-[#1B1C23] hover:bg-[#21232C] border border-[#292A32] flex items-center gap-2 text-[11px] whitespace-nowrap transition-colors"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                activeJob || (activeAgentLabel && !activeAgentLabel.toLowerCase().includes('idle'))
                  ? 'bg-[#9560F5]'
                  : 'bg-[#6B7280]'
              }`}
              aria-hidden="true"
            />
            <span className="text-[#8B8E98] font-medium">AI AGENT:</span>
            {activeJob ? (
              <span className="text-[#E5E7EB] font-medium font-mono-tabular">
                Working <span className="text-[#6B6E78]">•</span> {activeJob.title} (
                {activeJob.progress}%)
              </span>
            ) : activeAgentLabel ? (
              <span className="text-[#E5E7EB] font-medium truncate max-w-[200px]">
                {activeAgentLabel}
              </span>
            ) : (
              <span className="text-[#9CA3AF]">Idle • Studio Ready</span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenExportModal}
            className="h-[29px] px-3 rounded-md bg-[#8E55F6] hover:bg-[#9C69F8] text-white text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Video</span>
          </button>

          <button
            type="button"
            onClick={onTriggerRender}
            disabled={isRenderingRequest}
            className="h-[29px] px-3 rounded-md bg-[#1B1C23] hover:bg-[#242630] disabled:opacity-60 border border-[#2E303B] text-[#E5E7EB] text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>{isRenderingRequest ? 'Queuing...' : 'Render'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                if (!notifOpen && unreadCount > 0) {
                  onMarkNotificationsRead();
                }
              }}
              aria-label="Notifications"
              className="w-[29px] h-[29px] rounded-md hover:bg-[#1E2028] flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors relative"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#9560F5]" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-9 z-50 w-[290px] bg-[#1A1B22] border border-[#2E303C] rounded-md shadow-2xl overflow-hidden">
                <div className="px-3 py-2 border-b border-[#292A32] flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-white">
                    Studio Notifications
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="Close notifications"
                    className="text-[#6B6E78] hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="max-h-[240px] overflow-y-auto divide-y divide-[#252630]">
                  {notifications.slice(0, 6).map((item) => (
                    <div key={item.id} className="px-3 py-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#E5E7EB]">
                          {item.title}
                        </span>
                        <span className="text-[10px] text-[#6B6E78]">
                          {item.timestamp}
                        </span>
                      </div>
                      <p className="text-[#9CA3AF] mt-0.5 leading-snug">
                        {item.message}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectSection('settings')}
            aria-label="Open user settings"
            className="w-[28px] h-[28px] rounded-full overflow-hidden border border-[#2F313D] hover:border-[#9560F5] transition-colors shrink-0"
          >
            <img
              src="/assets/aistudio/image_f961548f.png"
              alt="Rick Sanchez"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover bg-[#232530]"
            />
          </button>
        </div>
      </div>

      {/* Compact Secondary Navigation Bar */}
      <nav
        aria-label="Project sections"
        className="h-[34px] px-4 border-b border-[#292A32] flex items-center gap-5 overflow-x-auto"
      >
        {SECONDARY_TABS.map((tab) => {
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSection(tab.id)}
              className={`h-full relative flex items-center text-[12px] whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'text-white font-medium'
                  : 'text-[#8B8E98] hover:text-[#E5E7EB]'
              }`}
            >
              <span>{tab.label}</span>
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#9560F5] rounded-t" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
