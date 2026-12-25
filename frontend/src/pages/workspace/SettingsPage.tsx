import { useCallback, useState } from 'react'
import { AutoRemindersCard } from '../../components/workspace/AutoRemindersCard'
import { PlanCard } from '../../components/workspace/PlanCard'
import { TeamCard } from '../../components/workspace/TeamCard'
import { AiConnection, WhatsAppConnection } from '../../components/workspace/ConnectionCards'
import { Card } from '../../components/ui/Card'
import { PageHeader, WorkspaceErrorState, WorkspaceSkeletonRows } from '../../components/workspace/WorkspaceStates'
import { titleCase } from '../../lib/formatWorkspace'
import { useAsyncData } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { CompanyConnections, WorkspaceSummary } from '../../types/workspace'

export function SettingsPage() {
  const { activeWorkspace } = useAuth()
  if (!activeWorkspace) return null
  return <SettingsView key={activeWorkspace.id} workspace={activeWorkspace} />
}

function SettingsView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config, can } = useAuth()
  const isAdmin = can('admin')
  const load = useCallback(async () => {
    // Only admins may see who is in the company.
    const [connections, people, waiting] = await Promise.all([
      workspaceApi.getConnections(config, workspace.id),
      isAdmin ? workspaceApi.listMembers(config, workspace.id) : { members: [] },
      isAdmin ? workspaceApi.listInvitations(config, workspace.id) : { invitations: [] },
    ])
    return { connections, members: people.members, invitations: waiting.invitations }
  }, [config, workspace.id, isAdmin])
  const { data: loaded, error, reload } = useAsyncData(load, 'Unable to load settings.')
  // A save answers with the new state, so it can be shown without loading the page again.
  const [saved, setSaved] = useState<CompanyConnections | null>(null)
  const data = loaded ? { ...loaded, connections: saved ?? loaded.connections } : null

  return (
    <>
      <PageHeader eyebrow="Company settings" title="Connections and people" description={`Connections and people for ${workspace.name}.`} />
      {error && !data ? (
        <WorkspaceErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <Card><WorkspaceSkeletonRows /></Card>
      ) : (
        <div className="ws-grid-2 items-start">
          <div className="ws-overview-stack">
            {data.connections.storage_warning ? (
              <p role="alert" className="ws-inline-warn">
                This server keeps its data in a temporary file, which is erased on every restart or update. Set DATABASE_URL
                to a permanent PostgreSQL database before relying on saved chats, borrowers or keys.
              </p>
            ) : null}
            <AiConnection workspaceId={workspace.id} connections={data.connections} onChange={setSaved} />
            <WhatsAppConnection workspaceId={workspace.id} connections={data.connections} onChange={setSaved} />
            <AutoRemindersCard
              workspaceId={workspace.id}
              saved={data.connections.auto_reminders ?? { enabled: false, days_before: 2 }}
              canChange={data.connections.can_change}
            />
          </div>

          <div className="ws-overview-stack">
            <Card className="ws-overview-panel">
              <h2 className="ws-section-title">Workspace</h2>
              <dl className="ws-facts mb-0!">
                <div><dt>Name</dt><dd>{workspace.name}</dd></div>
                <div><dt>Currency</dt><dd className="ws-mono">{workspace.currency}</dd></div>
                <div><dt>Lending type</dt><dd>{workspace.lending_type ? titleCase(workspace.lending_type) : 'Not set'}</dd></div>
              </dl>
            </Card>
            {data.connections.subscription ? <PlanCard plan={data.connections.subscription} currency={workspace.currency} /> : null}
            <TeamCard workspaceId={workspace.id} members={data.members} invitations={data.invitations} onChange={reload} />
          </div>
        </div>
      )}
    </>
  )
}
