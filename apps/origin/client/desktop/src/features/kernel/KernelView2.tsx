/**
 * KernelView2 - Self-contained kernel view using context
 *
 * Uses KernelContext for kernel state and operations.
 * Uses ProjectContext for activeProject and serverInfo.
 * Uses TerminalContext for terminal creation.
 */
import { useState, useCallback } from "react";
import { useKernel } from "@/context/KernelContext";
import { useActiveProject, useServerInfo } from "@/context/ProjectContext";
import { useTerminal } from "@/context/TerminalContext";
import { KernelView } from "./KernelView";
import type { BeadsIssue, ChatMessage } from "@/types";

/**
 * Kernel Dashboard with shell integration
 */
export function KernelView2() {
  const activeProject = useActiveProject();
  const serverInfo = useServerInfo();
  const { createSession } = useTerminal();

  const {
    snapshot,
    selectedIssueId,
    selectedIssue,
    visibleEvents,
    activeJobs,
    currentJobId,
    currentRunId,
    jobOutputs,
    filter,
    onlyReady,
    onlyActiveIssues,
    eventsForSelectedIssue,
    filteredIssues,
    workcells,
    selectedIssueWorkcells,
    counts,
    selectIssue,
    setFilter,
    setOnlyReady,
    setOnlyActiveIssues,
    setEventsForSelectedIssue,
    refresh,
    initBeads,
    runOnce,
    runWatch,
    stop,
    runIssueOnce,
    setIssueStatus,
    setIssueToolHint,
    toggleIssueTag,
    restartIssue,
  } = useKernel();

  // Workcell selection (local state for constellation view)
  const [_selectedWorkcellId, setSelectedWorkcellId] = useState<string | null>(null);

  // Chat state (local - not stored in context)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");

  // Issue creation form state (local - for modal)
  // Values are managed here, setters passed to child KernelView
  const [_newIssueTitle, setNewIssueTitle] = useState("");
  const [_newIssueDescription, setNewIssueDescription] = useState("");
  const [_newIssueTags, setNewIssueTags] = useState("");
  const [_newIssuePriority, setNewIssuePriority] = useState("");
  const [_newIssueToolHint, setNewIssueToolHint] = useState("");
  const [_newIssueRisk, setNewIssueRisk] = useState("");
  const [_newIssueSize, setNewIssueSize] = useState("");
  const [_isCreateIssueOpen, setIsCreateIssueOpen] = useState(false);

  // Handlers
  const handleRefresh = useCallback(() => {
    if (activeProject) {
      refresh();
    }
  }, [activeProject, refresh]);

  const handleCreateTerminalAt = useCallback(
    async (path: string) => {
      await createSession(path);
    },
    [createSession]
  );

  const handleSendChat = useCallback(() => {
    if (!chatInput.trim()) return;

    const id = crypto.randomUUID();
    const newMessage: ChatMessage = {
      id,
      role: "user",
      text: chatInput.trim(),
      ts: Date.now(),
    };
    setChatMessages((prev) => [...prev, newMessage]);
    setChatInput("");

    // Chat command handling would go here
    // For now, just acknowledge the message
    const response: ChatMessage = {
      id: crypto.randomUUID(),
      role: "system",
      text: "Chat commands are not yet implemented in the shell version.",
      ts: Date.now(),
    };
    setChatMessages((prev) => [...prev, response]);
  }, [chatInput]);

  const handleSetIssueStatus = useCallback(
    (issueId: string, status: string) => {
      setIssueStatus(issueId, status);
    },
    [setIssueStatus]
  );

  const handleRunIssueOnce = useCallback(
    (issueId: string) => {
      runIssueOnce(issueId);
    },
    [runIssueOnce]
  );

  const handleSetIssueToolHint = useCallback(
    (issueId: string, hint: string | null) => {
      setIssueToolHint(issueId, hint);
    },
    [setIssueToolHint]
  );

  const handleToggleIssueTag = useCallback(
    (issue: BeadsIssue, tag: string) => {
      toggleIssueTag(issue, tag);
    },
    [toggleIssueTag]
  );

  const handleRestartIssue = useCallback(
    (issue: BeadsIssue) => {
      restartIssue(issue);
    },
    [restartIssue]
  );

  return (
    <KernelView
      activeProject={activeProject}
      serverInfo={serverInfo}
      kernelSnapshot={snapshot}
      kernelCounts={counts}
      kernelWorkcells={workcells}
      filteredKernelIssues={filteredIssues}
      kernelSelectedIssueId={selectedIssueId}
      selectedKernelIssue={selectedIssue}
      selectedIssueWorkcells={selectedIssueWorkcells}
      kernelFilter={filter}
      setKernelFilter={setFilter}
      kernelOnlyReady={onlyReady}
      setKernelOnlyReady={setOnlyReady}
      kernelOnlyActiveIssues={onlyActiveIssues}
      setKernelOnlyActiveIssues={setOnlyActiveIssues}
      setKernelSelectedIssueId={selectIssue}
      visibleKernelEvents={visibleEvents}
      kernelEventsForSelectedIssue={eventsForSelectedIssue}
      setKernelEventsForSelectedIssue={setEventsForSelectedIssue}
      kernelRunId={currentRunId}
      kernelJobId={currentJobId}
      activeJobs={activeJobs}
      jobOutputs={jobOutputs}
      chatMessages={chatMessages}
      chatInput={chatInput}
      setChatInput={setChatInput}
      setSelectedWorkcellId={setSelectedWorkcellId}
      refreshKernel={handleRefresh}
      initBeads={initBeads}
      setNewIssueTitle={setNewIssueTitle}
      setNewIssueDescription={setNewIssueDescription}
      setNewIssueTags={setNewIssueTags}
      setNewIssuePriority={setNewIssuePriority}
      setNewIssueToolHint={setNewIssueToolHint}
      setNewIssueRisk={setNewIssueRisk}
      setNewIssueSize={setNewIssueSize}
      setIsCreateIssueOpen={setIsCreateIssueOpen}
      kernelInit={initBeads}
      kernelRunOnce={runOnce}
      kernelRunWatch={runWatch}
      kernelStop={stop}
      setIssueStatus={handleSetIssueStatus}
      kernelRunIssueOnce={handleRunIssueOnce}
      restartIssue={handleRestartIssue}
      createTerminalAt={handleCreateTerminalAt}
      setIssueToolHint={handleSetIssueToolHint}
      toggleIssueTag={handleToggleIssueTag}
      sendChat={handleSendChat}
    />
  );
}
