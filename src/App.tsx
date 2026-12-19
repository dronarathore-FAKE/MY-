import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExportModal } from './components/ExportModal';
import { SceneInspector } from './components/SceneInspector';
import { SceneTimeline } from './components/SceneTimeline';
import { Sidebar } from './components/Sidebar';
import { StudioSubViews } from './components/StudioSubViews';
import { TaskToast } from './components/TaskToast';
import { TopBar } from './components/TopBar';
import { VideoWorkspace } from './components/VideoWorkspace';
import {
  INITIAL_EXPORTS,
  INITIAL_JOBS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROJECTS_LIST,
  INITIAL_PROJECT_DETAIL,
} from './lib/seedData';
import {
  filterScenes,
  findSceneAtTime,
  type AutonomousAgentState,
  type ExportArtifact,
  type NotificationItem,
  type ProjectDetail,
  type ProjectSummary,
  type RenderPresetId,
  type Scene,
  type StudioJob,
  type StudioSection,
} from './lib/timeline';

export default function App() {
  const [activeSection, setActiveSection] = useState<StudioSection>('editor');
  const [workspace, setWorkspace] = useState('Personal Studio • V2');
  const [activeModel, setActiveModel] = useState('RicksClips-V2-Ultra');
  const [storageUsedGb, setStorageUsedGb] = useState(42.8);
  const [storageLimitGb, setStorageLimitGb] = useState(100);

  const [projects, setProjects] = useState<ProjectSummary[]>(INITIAL_PROJECTS_LIST);
  const [project, setProject] = useState<ProjectDetail>(INITIAL_PROJECT_DETAIL);
  const [selectedSceneId, setSelectedSceneId] = useState<string>('scene-04');
  const [agentState, setAgentState] = useState<AutonomousAgentState | undefined>(undefined);

  // Start playhead right at 00:34:12 (34.5s) inside Scene 04, matching reference
  const [currentTime, setCurrentTime] = useState<number>(34.5);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [isSavingScene, setIsSavingScene] = useState(false);
  const [isRenderingRequest, setIsRenderingRequest] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const [jobs, setJobs] = useState<StudioJob[]>(INITIAL_JOBS);
  const [exports, setExports] = useState<ExportArtifact[]>(INITIAL_EXPORTS);
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);

  const lastTickRef = useRef<number | null>(null);

  const fetchProjectAndStudio = useCallback(async (projectId: string, preserveSelection = false) => {
    try {
      const [studioRes, projRes, exportsRes, jobsRes, agentRes] = await Promise.all([
        fetch('/api/studio'),
        fetch(`/api/projects/${projectId}`),
        fetch('/api/exports'),
        fetch('/api/jobs'),
        fetch(`/api/projects/${projectId}/agent`),
      ]);
      if (studioRes.ok) {
        const sData = await studioRes.json();
        setWorkspace(sData.workspace);
        setActiveModel(sData.activeModel);
        setStorageUsedGb(sData.storageUsedGb);
        setStorageLimitGb(sData.storageLimitGb);
        if (Array.isArray(sData.projects)) setProjects(sData.projects);
      }
      if (projRes.ok) {
        const pData = await projRes.json();
        if (pData.project) {
          setProject(pData.project);
          if (!preserveSelection) {
            const hasScene04 = pData.project.scenes.find((s: Scene) => s.id === 'scene-04');
            const firstScene = hasScene04 ?? pData.project.scenes[0];
            if (firstScene) {
              setSelectedSceneId(firstScene.id);
              setCurrentTime(firstScene.id === 'scene-04' ? 34.5 : firstScene.startSec);
            }
          }
        }
      }
      if (exportsRes.ok) {
        const eData = await exportsRes.json();
        if (Array.isArray(eData.exports)) setExports(eData.exports);
      }
      if (jobsRes.ok) {
        const jData = await jobsRes.json();
        if (Array.isArray(jData.jobs)) setJobs(jData.jobs);
        if (Array.isArray(jData.notifications)) setNotifications(jData.notifications);
      }
      if (agentRes.ok) {
        const aData = await agentRes.json();
        if (aData.agent) setAgentState(aData.agent);
      }
    } catch {
      // Initial seed state remains available if offline
    }
  }, []);

  const refreshAgentState = useCallback(async (projectId: string) => {
    try {
      const res = await fetch(`/api/projects/${projectId}/agent`);
      if (res.ok) {
        const data = await res.json();
        if (data.agent) setAgentState(data.agent);
      }
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    void fetchProjectAndStudio('mars-colony');
  }, [fetchProjectAndStudio]);

  const isAgentActive = Boolean(
    agentState &&
      [
        'researching',
        'writing_script',
        'planning_scenes',
        'generating_voice',
        'rendering_video',
        'quality_checking',
      ].includes(agentState.status)
  );

  // Poll real backend job & agent state
  useEffect(() => {
    const hasRunning =
      isAgentActive || jobs.some((j) => j.status === 'running' || j.status === 'queued');
    const intervalMs = hasRunning ? 1200 : 4000;
    const timer = window.setInterval(async () => {
      try {
        const [jobsRes, agentRes] = await Promise.all([
          fetch('/api/jobs'),
          fetch(`/api/projects/${project.id}/agent`),
        ]);
        if (jobsRes.ok) {
          const data = await jobsRes.json();
          if (Array.isArray(data.jobs)) setJobs(data.jobs);
          if (Array.isArray(data.notifications)) setNotifications(data.notifications);
          if (typeof data.storageUsedGb === 'number') setStorageUsedGb(data.storageUsedGb);
        }
        if (agentRes.ok) {
          const aData = await agentRes.json();
          if (aData.agent) setAgentState(aData.agent);
        }
        if (hasRunning) {
          const [expRes, projRes] = await Promise.all([
            fetch('/api/exports'),
            fetch(`/api/projects/${project.id}`),
          ]);
          if (expRes.ok) {
            const expData = await expRes.json();
            if (Array.isArray(expData.exports)) setExports(expData.exports);
          }
          if (projRes.ok) {
            const pData = await projRes.json();
            if (pData.project) setProject(pData.project);
          }
        }
      } catch {
        // Ignore transient poll errors
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [jobs, isAgentActive, project.id]);

  const activeScene = useMemo(() => {
    return (
      project.scenes.find((s) => s.id === selectedSceneId) ??
      project.scenes[0]
    );
  }, [project.scenes, selectedSceneId]);

  const matchingScenes = useMemo(
    () => filterScenes(project.scenes, searchQuery),
    [project.scenes, searchQuery]
  );

  const activeJob = useMemo(
    () => jobs.find((j) => j.status === 'running' || j.status === 'queued'),
    [jobs]
  );

  const toastJob = useMemo(
    () =>
      jobs.find(
        (j) =>
          (j.status === 'running' || j.status === 'queued') && !j.dismissed
      ),
    [jobs]
  );

  const activeJobCount = useMemo(
    () => jobs.filter((j) => j.status === 'running' || j.status === 'queued').length,
    [jobs]
  );

  const renderedExportForProject = useMemo(
    () => exports.find((e) => e.projectId === project.id && e.status === 'Ready' && Boolean(e.videoUrl)),
    [exports, project.id]
  );

  const activeAgentLabel = useMemo(() => {
    if (!agentState || agentState.status === 'idle') return 'Idle • Studio Ready';
    if (agentState.status === 'completed') return 'Completed • MP4 Ready';
    if (agentState.status === 'awaiting_topic_approval') return 'Gate • Select Topic';
    if (agentState.status === 'awaiting_script_approval') return 'Gate • Approve Script';
    return `${agentState.status.replace(/_/g, ' ')} (${agentState.progress}%)`;
  }, [agentState]);

  const sequenceDurationSec = useMemo(() => {
    const lastEnd =
      project.scenes.length > 0
        ? project.scenes[project.scenes.length - 1].endSec
        : 72;
    return Math.max(project.totalDurationSec, lastEnd);
  }, [project.scenes, project.totalDurationSec]);

  // Smooth playback loop
  useEffect(() => {
    if (!isPlaying) {
      lastTickRef.current = null;
      return;
    }

    let rafId = 0;
    const step = (now: number) => {
      if (lastTickRef.current === null) {
        lastTickRef.current = now;
      }
      const dt = Math.min(0.1, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;

      setCurrentTime((prev) => {
        let next = prev + dt;
        const maxT = sequenceDurationSec;
        if (next >= maxT) {
          if (isLooping) {
            next = 0;
          } else {
            setIsPlaying(false);
            return maxT;
          }
        }
        const atScene = findSceneAtTime(project.scenes, next);
        if (atScene && atScene.id !== selectedSceneId) {
          setSelectedSceneId(atScene.id);
        }
        return next;
      });

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, isLooping, project.scenes, selectedSceneId, sequenceDurationSec]);

  // Keyboard shortcut: Space toggles playback when not typing in an input/textarea
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && activeSection === 'editor') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection]);

  const handleSelectScene = (scene: Scene) => {
    setSelectedSceneId(scene.id);
    setCurrentTime(scene.startSec);
    setInspectorCollapsed(false);
  };

  const handleSeek = (timeSec: number) => {
    const clamped = Math.max(0, Math.min(sequenceDurationSec, timeSec));
    setCurrentTime(clamped);
    const matched = findSceneAtTime(project.scenes, clamped);
    if (matched) {
      setSelectedSceneId(matched.id);
    }
  };

  const handlePrevScene = () => {
    const idx = project.scenes.findIndex((s) => s.id === selectedSceneId);
    const prevIdx = Math.max(0, idx - 1);
    const target = project.scenes[prevIdx];
    if (target) handleSelectScene(target);
  };

  const handleNextScene = () => {
    const idx = project.scenes.findIndex((s) => s.id === selectedSceneId);
    const nextIdx = Math.min(project.scenes.length - 1, idx + 1);
    const target = project.scenes[nextIdx];
    if (target) handleSelectScene(target);
  };

  const handleApplySceneChanges = async (
    sceneId: string,
    updates: Partial<Scene>
  ) => {
    setIsSavingScene(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/scenes/${sceneId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.project) {
          setProject(data.project);
        }
      }
    } finally {
      setIsSavingScene(false);
    }
  };

  const handleRegenerateScene = async (sceneId: string) => {
    const res = await fetch(
      `/api/projects/${project.id}/scenes/${sceneId}/regenerate`,
      { method: 'POST' }
    );
    if (res.ok) {
      const data = await res.json();
      if (data.job) {
        setJobs((prev) => [data.job, ...prev]);
      }
      if (data.project) {
        setProject(data.project);
      } else if (data.scene) {
        setProject((prev) => ({
          ...prev,
          scenes: prev.scenes.map((s) => (s.id === sceneId ? data.scene : s)),
        }));
      }
    }
  };

  const handleSyncAudio = async (sceneId: string) => {
    const res = await fetch(
      `/api/projects/${project.id}/scenes/${sceneId}/sync-audio`,
      { method: 'POST' }
    );
    if (res.ok) {
      const data = await res.json();
      if (data.project) setProject(data.project);
      if (data.job) setJobs((prev) => [data.job, ...prev]);
    }
  };

  const handleTriggerRender = async () => {
    setIsRenderingRequest(true);
    try {
      const presetId: RenderPresetId =
        project.aspectRatio === '9:16' ? 'draft-720x1280' : 'draft-1280x720';
      const res = await fetch(`/api/projects/${project.id}/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ presetId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to start render');
      }
      const data = await res.json();
      if (data.job) setJobs((prev) => [data.job, ...prev]);
      if (data.project) setProject(data.project);
      setActiveSection('exports');
    } finally {
      setIsRenderingRequest(false);
    }
  };

  const handleStartExport = async (
    format: ExportArtifact['format'],
    presetId?: RenderPresetId
  ) => {
    const res = await fetch(`/api/projects/${project.id}/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format, presetId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Export failed (HTTP ${res.status})`);
    }
    if (data.job) setJobs((prev) => [data.job, ...prev]);
    if (data.exportArtifact) {
      setExports((prev) => [data.exportArtifact, ...prev]);
    }
    // Navigate directly to Exports so the user immediately sees live render progress & download
    setActiveSection('exports');
  };

  const handleDismissJobToast = async (jobId: string) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, dismissed: true } : j))
    );
    await fetch(`/api/jobs/${jobId}/dismiss`, { method: 'POST' });
  };

  const handleMarkNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await fetch('/api/notifications/read-all', { method: 'POST' });
  };

  const handleSwitchProject = async (projectId: string) => {
    setIsPlaying(false);
    await fetchProjectAndStudio(projectId);
    setActiveSection('editor');
  };

  const handleChangeWorkspace = async (nextWs: string) => {
    setWorkspace(nextWs);
    await fetch('/api/studio/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace: nextWs }),
    });
  };

  const handleUpdateStudioSettings = async (
    nextWs: string,
    nextModel: string
  ) => {
    setWorkspace(nextWs);
    setActiveModel(nextModel);
    await fetch('/api/studio/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace: nextWs, activeModel: nextModel }),
    });
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#101114] text-[#F3F4F6] flex">
      {/* Left Navigation Sidebar */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        workspace={workspace}
        onChangeWorkspace={handleChangeWorkspace}
        projectCount={projects.length}
        activeJobCount={activeJobCount}
        activeModel={activeModel}
        storageUsedGb={storageUsedGb}
        storageLimitGb={storageLimitGb}
      />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        <TopBar
          projectTitle={project.title}
          isDemoProject={project.isDemo}
          projects={projects}
          onSwitchProject={handleSwitchProject}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          matchingScenes={matchingScenes}
          onJumpToScene={(sceneId) => {
            const target = project.scenes.find((s) => s.id === sceneId);
            if (target) handleSelectScene(target);
          }}
          activeJob={activeJob}
          activeAgentLabel={activeAgentLabel}
          onOpenExportModal={() => setExportModalOpen(true)}
          onTriggerRender={handleTriggerRender}
          isRenderingRequest={isRenderingRequest}
          notifications={notifications}
          onMarkNotificationsRead={handleMarkNotificationsRead}
        />

        {activeSection === 'editor' && activeScene ? (
          <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Upper Split: Central Video Workspace + Right Scene Inspector */}
            <div className="flex-1 min-h-0 flex overflow-hidden">
              <VideoWorkspace
                scene={activeScene}
                currentTime={currentTime}
                totalDurationSec={sequenceDurationSec}
                resolution={project.resolution}
                fps={project.fps}
                aspectRatio={project.aspectRatio}
                isPlaying={isPlaying}
                isLooping={isLooping}
                volume={volume}
                isMuted={isMuted}
                inspectorCollapsed={inspectorCollapsed}
                renderedExport={renderedExportForProject}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSeek={handleSeek}
                onPrevScene={handlePrevScene}
                onNextScene={handleNextScene}
                onToggleLoop={() => setIsLooping((l) => !l)}
                onVolumeChange={(v) => {
                  setVolume(v);
                  if (v > 0 && isMuted) setIsMuted(false);
                }}
                onToggleMute={() => setIsMuted((m) => !m)}
                onOpenInspector={() => setInspectorCollapsed(false)}
              />

              {!inspectorCollapsed && (
                <SceneInspector
                  scene={activeScene}
                  onApplyChanges={handleApplySceneChanges}
                  onRegenerateScene={handleRegenerateScene}
                  onSyncAudio={handleSyncAudio}
                  onCloseInspector={() => setInspectorCollapsed(true)}
                  isSaving={isSavingScene}
                />
              )}
            </div>

            {/* Bottom Multitrack Scene Timeline */}
            <SceneTimeline
              scenes={project.scenes}
              selectedSceneId={activeScene.id}
              currentTime={currentTime}
              backgroundMusic={project.backgroundMusic}
              searchQuery={searchQuery}
              onSelectScene={handleSelectScene}
              onSeek={handleSeek}
            />
          </main>
        ) : (
          <StudioSubViews
            section={activeSection === 'editor' ? 'overview' : activeSection}
            project={project}
            projects={projects}
            jobs={jobs}
            exports={exports}
            agentState={agentState}
            workspace={workspace}
            activeModel={activeModel}
            storageUsedGb={storageUsedGb}
            storageLimitGb={storageLimitGb}
            onSelectSection={setActiveSection}
            onSwitchProject={handleSwitchProject}
            onProjectCreated={async (newId) => {
              await fetchProjectAndStudio(newId);
              setActiveSection('research');
            }}
            onRefreshProject={() => fetchProjectAndStudio(project.id, true)}
            onRefreshAgent={() => refreshAgentState(project.id)}
            onOpenSceneInEditor={(scene) => {
              handleSelectScene(scene);
              setActiveSection('editor');
            }}
            onUpdateScene={handleApplySceneChanges}
            onTriggerRender={handleTriggerRender}
            onOpenExportModal={() => setExportModalOpen(true)}
            onUpdateStudioSettings={handleUpdateStudioSettings}
          />
        )}
      </div>

      {/* Bottom-Right Live Task Notification */}
      <TaskToast
        job={toastJob}
        onDismiss={handleDismissJobToast}
        onOpenQueue={() => setActiveSection('queue')}
      />

      {/* Export Dialog */}
      <ExportModal
        open={exportModalOpen}
        projectTitle={project.title}
        resolution={project.resolution}
        fps={project.fps}
        aspectRatio={project.aspectRatio}
        sceneCount={project.scenes.length}
        onClose={() => setExportModalOpen(false)}
        onStartExport={handleStartExport}
      />
    </div>
  );
}
