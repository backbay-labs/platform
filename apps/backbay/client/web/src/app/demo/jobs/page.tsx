'use client';

/**
 * Jobs Demo Page
 *
 * Demonstrates the JobsVisualization component with real-time SSE updates
 * and QuantumField visual effects for job state transitions.
 */

import { useState, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import styled from 'styled-components';
import { BackbayCanvas } from '@/components/three/field';
import { JobsVisualization } from '@/components/three/jobs';
import { useJobs } from '@/hooks/useJobs';
import type { Job, JobStatus } from '@/lib/api/jobs';

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Container = styled.div`
  width: 100vw;
  height: 100vh;
  background: #0a0a0a;
  position: relative;
  overflow: hidden;
`;

const CanvasContainer = styled.div`
  position: absolute;
  inset: 0;
  z-index: 1;
`;

const ControlPanel = styled.div`
  position: absolute;
  top: 20px;
  right: 20px;
  z-index: 10;
  background: rgba(0, 0, 0, 0.8);
  border: 1px solid #333;
  border-radius: 8px;
  padding: 16px;
  min-width: 280px;
  font-family: 'JetBrains Mono', monospace;
  color: #fff;
`;

const PanelHeader = styled.div`
  font-size: 14px;
  color: #00f0ff;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid #333;
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const StatusDot = styled.span<{ $connected: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $connected }) => ($connected ? '#00ff88' : '#ff5555')};
  display: inline-block;
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
`;

const Button = styled.button<{ $variant?: 'primary' | 'secondary' | 'danger' }>`
  flex: 1;
  padding: 8px 12px;
  border: 1px solid;
  border-radius: 4px;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;

  ${({ $variant = 'secondary' }) => {
    switch ($variant) {
      case 'primary':
        return `
          background: #00f0ff20;
          border-color: #00f0ff;
          color: #00f0ff;
          &:hover { background: #00f0ff40; }
        `;
      case 'danger':
        return `
          background: #ff555520;
          border-color: #ff5555;
          color: #ff5555;
          &:hover { background: #ff555540; }
        `;
      default:
        return `
          background: #ffffff10;
          border-color: #555;
          color: #aaa;
          &:hover { background: #ffffff20; }
        `;
    }
  }}
`;

const JobList = styled.div`
  max-height: 300px;
  overflow-y: auto;
  margin-top: 12px;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: #111;
  }

  &::-webkit-scrollbar-thumb {
    background: #333;
    border-radius: 2px;
  }
`;

const JobItem = styled.div<{ $status: JobStatus }>`
  padding: 8px;
  border-radius: 4px;
  margin-bottom: 4px;
  background: #111;
  border-left: 3px solid;

  ${({ $status }) => {
    const colors: Record<JobStatus, string> = {
      queued: '#00f0ff',
      running: '#00f0ff',
      completed: '#00ff88',
      blocked: '#ffaa00',
      quarantine: '#ff0055',
    };
    return `border-color: ${colors[$status]};`;
  }}
`;

const JobName = styled.div`
  font-size: 12px;
  color: #fff;
`;

const JobMeta = styled.div`
  font-size: 10px;
  color: #666;
  margin-top: 4px;
  display: flex;
  gap: 8px;
`;

const SelectedJob = styled.div`
  margin-top: 12px;
  padding: 12px;
  background: #111;
  border-radius: 4px;
  border: 1px solid #00f0ff40;
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export default function JobsDemoPage() {
  const { jobs, isConnected, createJob, updateJob, deleteJob, startSimulation } = useJobs();
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);

  // Create a new job
  const handleCreateJob = useCallback(async () => {
    const types = ['build', 'test', 'deploy', 'analyze'];
    const type = types[Math.floor(Math.random() * types.length)];
    await createJob({
      type,
      name: `New ${type} job ${Date.now().toString(36)}`,
    });
  }, [createJob]);

  // Advance a job's status
  const handleAdvanceStatus = useCallback(async () => {
    if (!selectedJob) return;

    const statusOrder: JobStatus[] = ['queued', 'running', 'completed'];
    const currentIndex = statusOrder.indexOf(selectedJob.status);
    const nextStatus = statusOrder[currentIndex + 1];

    if (nextStatus) {
      await updateJob(selectedJob.id, { status: nextStatus });
    }
  }, [selectedJob, updateJob]);

  // Block a job
  const handleBlockJob = useCallback(async () => {
    if (!selectedJob) return;
    await updateJob(selectedJob.id, { status: 'blocked' });
  }, [selectedJob, updateJob]);

  // Quarantine a job
  const handleQuarantineJob = useCallback(async () => {
    if (!selectedJob) return;
    await updateJob(selectedJob.id, { status: 'quarantine' });
  }, [selectedJob, updateJob]);

  // Delete a job
  const handleDeleteJob = useCallback(async () => {
    if (!selectedJob) return;
    await deleteJob(selectedJob.id);
    setSelectedJob(null);
  }, [selectedJob, deleteJob]);

  return (
    <Container>
      {/* Ambient QuantumField background */}
      <BackbayCanvas
        zIndex={0}
        theme="cathedral"
        performanceLevel="medium"
        trackHover={true}
        trackClick={true}
      />

      {/* 3D JobCluster canvas */}
      <CanvasContainer>
        <Canvas
          camera={{ position: [0, 5, 12], fov: 50 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
          style={{ background: 'transparent' }}
        >
          <ambientLight intensity={0.3} />
          <pointLight position={[10, 10, 10]} intensity={0.8} />
          <pointLight position={[-10, -10, -10]} intensity={0.4} color="#00f0ff" />

          <JobsVisualization
            position={[0, 0, 0]}
            enableFieldEffects={true}
            onJobSelect={setSelectedJob}
          />

          <OrbitControls
            enableDamping
            dampingFactor={0.05}
            minDistance={5}
            maxDistance={30}
            autoRotate
            autoRotateSpeed={0.5}
          />
        </Canvas>
      </CanvasContainer>

      {/* Control Panel */}
      <ControlPanel>
        <PanelHeader>
          <span>Jobs Control</span>
          <StatusDot $connected={isConnected} title={isConnected ? 'Connected' : 'Disconnected'} />
        </PanelHeader>

        <ButtonRow>
          <Button $variant="primary" onClick={handleCreateJob}>
            + Create Job
          </Button>
          <Button onClick={startSimulation}>
            ▶ Simulate
          </Button>
        </ButtonRow>

        {selectedJob && (
          <>
            <SelectedJob>
              <JobName>{selectedJob.name}</JobName>
              <JobMeta>
                <span>{selectedJob.type}</span>
                <span>•</span>
                <span>{selectedJob.status}</span>
                {selectedJob.progress !== undefined && selectedJob.progress > 0 && (
                  <>
                    <span>•</span>
                    <span>{selectedJob.progress}%</span>
                  </>
                )}
              </JobMeta>
            </SelectedJob>

            <ButtonRow>
              <Button onClick={handleAdvanceStatus} disabled={selectedJob.status === 'completed'}>
                Advance →
              </Button>
              <Button onClick={handleBlockJob}>
                Block
              </Button>
            </ButtonRow>

            <ButtonRow>
              <Button onClick={handleQuarantineJob}>
                Quarantine
              </Button>
              <Button $variant="danger" onClick={handleDeleteJob}>
                Delete
              </Button>
            </ButtonRow>
          </>
        )}

        <JobList>
          {jobs.map((job) => (
            <JobItem
              key={job.id}
              $status={job.status}
              onClick={() => setSelectedJob(job)}
              style={{
                outline: selectedJob?.id === job.id ? '1px solid #00f0ff' : 'none',
              }}
            >
              <JobName>{job.name}</JobName>
              <JobMeta>
                <span>{job.type}</span>
                <span>•</span>
                <span>{job.status}</span>
                {job.progress !== undefined && job.progress > 0 && (
                  <>
                    <span>•</span>
                    <span>{job.progress}%</span>
                  </>
                )}
              </JobMeta>
            </JobItem>
          ))}
        </JobList>
      </ControlPanel>
    </Container>
  );
}
