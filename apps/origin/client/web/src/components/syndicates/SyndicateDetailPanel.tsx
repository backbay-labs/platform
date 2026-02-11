import type { Syndicate, Person, Role, Ritual } from "@/types/syndicates";
import { cn } from "@/lib/utils";
import { GlowButton } from "@backbay/glia";
import { 
  Users, Calendar, Settings, Activity, Shield, MoreHorizontal, 
  UserPlus, LogOut, MessageSquare, Archive, Bell, VolumeX 
} from "lucide-react";
import { useState } from "react";
import { people } from "./data";

interface SyndicateDetailPanelProps {
  syndicate: Syndicate | null;
  currentUserId: string;
  onJoin: (id: string) => void;
  onRequest: (id: string) => void;
  onLeave: (id: string) => void;
  onOpenComms: (id: string) => void;
  onUpdateSyndicate: (id: string, updates: Partial<Syndicate>) => void;
  onBrowseFeatured: () => void;
}

type Tab = "overview" | "members" | "rituals" | "settings";

export function SyndicateDetailPanel({
  syndicate,
  currentUserId,
  onJoin,
  onRequest,
  onLeave,
  onOpenComms,
  onUpdateSyndicate,
  onBrowseFeatured,
}: SyndicateDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<Tab>("overview");

  if (!syndicate) {
    return (
      <div className="flex h-full w-[400px] flex-shrink-0 flex-col items-center justify-center border-l border-white/5 bg-[#050609] p-8 text-center">
        <div className="mb-6 rounded-full bg-white/5 p-4 ring-1 ring-white/10">
          <Users className="h-8 w-8 text-slate-500" />
        </div>
        <h2 className="mb-2 text-xl font-display font-semibold text-slate-200">
          Dock with a syndicate
        </h2>
        <p className="mb-8 text-sm text-slate-400">
          Select a syndicate on the left to see its orbit, rituals, and members.
        </p>
        <GlowButton onClick={onBrowseFeatured}>
          Browse Featured Syndicates
        </GlowButton>
      </div>
    );
  }

  const membership = syndicate.members.find(m => m.personId === currentUserId);
  const isMember = !!membership;
  const isAdmin = membership?.role === "admin";

  const activityStatus = 
    syndicate.activityLevel > 0.7 ? "Active" :
    syndicate.activityLevel > 0.3 ? "Cooling down" : "On hiatus";

  const activityColor = 
    syndicate.activityLevel > 0.7 ? "text-green-400" :
    syndicate.activityLevel > 0.3 ? "text-yellow-400" : "text-slate-400";

  return (
    <div className="flex h-full w-[400px] flex-shrink-0 flex-col border-l border-white/5 bg-[#050609]">
      {/* Header */}
      <div className="border-b border-white/5 p-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-neon">
                Syndicate
              </span>
              <span className="h-1 w-1 rounded-full bg-slate-600" />
              <span className={cn("text-[10px] font-medium uppercase tracking-wide", activityColor)}>
                {activityStatus}
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white">{syndicate.name}</h1>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-sm font-bold text-slate-300">
            {syndicate.name.substring(0, 2).toUpperCase()}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex w-full border-b border-white/5 px-2">
        {(["overview", "members", "rituals", ...(isAdmin ? ["settings"] : [])] as Tab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "flex-1 py-3 text-[11px] font-medium uppercase tracking-wider transition-all",
              activeTab === tab
                ? "border-b-2 border-cyan-neon text-cyan-neon"
                : "text-slate-500 hover:text-slate-300"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === "overview" && (
          <OverviewTab
            syndicate={syndicate}
            isMember={isMember}
            isAdmin={isAdmin}
            onJoin={() => onJoin(syndicate.id)}
            onRequest={() => onRequest(syndicate.id)}
            onLeave={() => onLeave(syndicate.id)}
            onOpenComms={() => onOpenComms(syndicate.id)}
            onInvite={() => setActiveTab("settings")} // Simplified redirect
            onEdit={() => setActiveTab("settings")}
          />
        )}
        {activeTab === "members" && (
          <MembersTab
            syndicate={syndicate}
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            onUpdateMember={(pid, role) => {
              const newMembers = syndicate.members.map(m => 
                m.personId === pid ? { ...m, role } : m
              );
              onUpdateSyndicate(syndicate.id, { members: newMembers });
            }}
            onRemoveMember={(pid) => {
               const newMembers = syndicate.members.filter(m => m.personId !== pid);
               onUpdateSyndicate(syndicate.id, { members: newMembers });
            }}
            onApproveRequest={(pid) => {
              const request = syndicate.pendingRequests?.find(m => m.personId === pid);
              if (!request) return;
              const newMembers = [...syndicate.members, { ...request, role: "member" as Role }];
              const newRequests = syndicate.pendingRequests?.filter(m => m.personId !== pid);
              onUpdateSyndicate(syndicate.id, { members: newMembers, pendingRequests: newRequests });
            }}
            onDeclineRequest={(pid) => {
               const newRequests = syndicate.pendingRequests?.filter(m => m.personId !== pid);
               onUpdateSyndicate(syndicate.id, { pendingRequests: newRequests });
            }}
          />
        )}
        {activeTab === "rituals" && (
          <RitualsTab
            syndicate={syndicate}
            isAdmin={isAdmin}
            onUpdateRitual={(rid, changes) => {
              const newRituals = syndicate.rituals?.map(r => 
                r.id === rid ? { ...r, ...changes } : r
              );
              onUpdateSyndicate(syndicate.id, { rituals: newRituals });
            }}
            onAddRitual={(ritual) => {
               const newRituals = [...(syndicate.rituals || []), ritual];
               onUpdateSyndicate(syndicate.id, { rituals: newRituals });
            }}
          />
        )}
        {activeTab === "settings" && isAdmin && (
          <SettingsTab
            syndicate={syndicate}
            onUpdate={(updates) => onUpdateSyndicate(syndicate.id, updates)}
          />
        )}
      </div>
    </div>
  );
}

// --- Sub-Components ---

function OverviewTab({
  syndicate,
  isMember,
  isAdmin,
  onJoin,
  onRequest,
  onLeave,
  onOpenComms,
  onInvite,
  onEdit,
}: {
  syndicate: Syndicate;
  isMember: boolean;
  isAdmin: boolean;
  onJoin: () => void;
  onRequest: () => void;
  onLeave: () => void;
  onOpenComms: () => void;
  onInvite: () => void;
  onEdit: () => void;
}) {
  return (
    <div className="space-y-8">
      {/* Purpose */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Purpose</h3>
        <p className="text-sm leading-relaxed text-slate-300">{syndicate.description}</p>
      </div>

      {/* Tags */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Focus</h3>
        <div className="flex flex-wrap gap-2">
          {syndicate.focusTags.map(tag => (
            <span key={tag} className="rounded bg-white/5 px-2 py-1 text-xs text-slate-300 border border-white/10">
              {tag}
            </span>
          ))}
          <span className="rounded bg-white/5 px-2 py-1 text-xs text-slate-300 border border-white/10">
            {syndicate.cadence}
          </span>
        </div>
      </div>

      {/* Anchor Mission */}
      {syndicate.anchorMissionName && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Anchor Mission</h3>
          <div className="flex items-center gap-3 rounded-lg border border-cyan-neon/20 bg-cyan-neon/5 p-3">
             <div className="flex h-8 w-8 items-center justify-center rounded bg-cyan-neon/20 text-cyan-neon">
               <Activity className="h-4 w-4" />
             </div>
             <div>
               <div className="text-sm font-semibold text-slate-200">{syndicate.anchorMissionName}</div>
               <div className="text-[10px] text-slate-400">Attached Mission</div>
             </div>
          </div>
        </div>
      )}

      {/* Access Rules */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Joining</h3>
        <p className="text-xs text-slate-400">
          {syndicate.access === "open" && "Open to anyone."}
          {syndicate.access === "request" && "Requires admin approval."}
          {syndicate.access === "invite" && "Invite-only."}
        </p>
      </div>

      {/* Actions */}
      <div className="pt-4 space-y-3">
        {!isMember ? (
          <GlowButton className="w-full justify-center" onClick={syndicate.access === "open" ? onJoin : onRequest}>
            {syndicate.access === "open" ? "Join Syndicate" : "Request to Join"}
          </GlowButton>
        ) : (
          <>
            <GlowButton className="w-full justify-center" onClick={onOpenComms}>
              <MessageSquare className="mr-2 h-4 w-4" />
              Open Comms
            </GlowButton>
            
            {isAdmin ? (
               <div className="grid grid-cols-2 gap-2">
                 <GlowButton variant="outline" className="justify-center" onClick={onInvite}>
                   <UserPlus className="mr-2 h-3 w-3" /> Invite
                 </GlowButton>
                 <GlowButton variant="outline" className="justify-center" onClick={onEdit}>
                   <Settings className="mr-2 h-3 w-3" /> Edit
                 </GlowButton>
               </div>
            ) : (
              <button 
                onClick={onLeave}
                className="w-full py-2 text-xs font-medium text-red-400 hover:text-red-300 transition-colors"
              >
                Leave Syndicate
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function MembersTab({
  syndicate,
  isAdmin,
  currentUserId,
  onUpdateMember,
  onRemoveMember,
  onApproveRequest,
  onDeclineRequest
}: {
  syndicate: Syndicate;
  isAdmin: boolean;
  currentUserId: string;
  onUpdateMember: (pid: string, role: Role) => void;
  onRemoveMember: (pid: string) => void;
  onApproveRequest: (pid: string) => void;
  onDeclineRequest: (pid: string) => void;
}) {
  const getPerson = (pid: string) => people.find(p => p.id === pid);

  return (
    <div className="space-y-6">
      {/* Requests */}
      {isAdmin && syndicate.pendingRequests && syndicate.pendingRequests.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-neon">Pending Requests</h3>
          {syndicate.pendingRequests.map(req => {
            const person = getPerson(req.personId);
            if (!person) return null;
            return (
              <div key={req.personId} className="flex items-center justify-between rounded-lg bg-white/5 p-3">
                 <div className="flex items-center gap-3">
                   <div className="h-8 w-8 rounded-full bg-slate-700 flex items-center justify-center text-xs">{person.initials}</div>
                   <div>
                     <div className="text-sm font-medium text-slate-200">{person.name}</div>
                     <div className="text-[10px] text-slate-500">Wants to join</div>
                   </div>
                 </div>
                 <div className="flex gap-1">
                   <button onClick={() => onDeclineRequest(req.personId)} className="p-1.5 text-slate-400 hover:bg-white/5 rounded">
                      <LogOut className="h-4 w-4" />
                   </button>
                    <button onClick={() => onApproveRequest(req.personId)} className="p-1.5 text-cyan-neon hover:bg-cyan-neon/10 rounded">
                      <UserPlus className="h-4 w-4" />
                   </button>
                 </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Members List */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
           Members ({syndicate.members.length})
        </h3>
        <div className="space-y-2">
          {syndicate.members.map(member => {
             const person = getPerson(member.personId);
             if (!person) return null;
             const isMe = member.personId === currentUserId;

             return (
               <div key={member.personId} className="group flex items-center justify-between rounded-lg border border-transparent p-2 hover:border-white/5 hover:bg-white/5">
                 <div className="flex items-center gap-3">
                   <div className="h-8 w-8 rounded-full bg-slate-700 flex items-center justify-center text-xs text-white border border-white/10">
                     {person.initials}
                   </div>
                   <div>
                     <div className="flex items-center gap-2">
                       <span className="text-sm font-medium text-slate-200">{person.name}</span>
                       {isMe && <span className="text-[10px] text-slate-500">(You)</span>}
                     </div>
                     <div className="flex items-center gap-2">
                       <span className={cn(
                         "text-[10px] font-medium uppercase",
                         member.role === "admin" ? "text-purple-400" : "text-slate-500"
                       )}>
                         {member.role}
                       </span>
                       <span className="text-[10px] text-slate-600">• {person.primaryFocus}</span>
                     </div>
                   </div>
                 </div>
                 
                 {isAdmin && !isMe && (
                   <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                     <button 
                       title="Remove member"
                       onClick={() => onRemoveMember(member.personId)}
                       className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                     >
                       <LogOut className="h-3.5 w-3.5" />
                     </button>
                   </div>
                 )}
               </div>
             );
          })}
        </div>
      </div>
    </div>
  );
}

function RitualsTab({
  syndicate,
  isAdmin,
  onUpdateRitual,
  onAddRitual
}: {
  syndicate: Syndicate;
  isAdmin: boolean;
  onUpdateRitual: (rid: string, changes: Partial<Ritual>) => void;
  onAddRitual: (ritual: Ritual) => void;
}) {
  const rituals = syndicate.rituals || [];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {rituals.map(ritual => (
          <div key={ritual.id} className="rounded-lg border border-white/5 bg-white/5 p-4">
             <div className="mb-2 flex items-start justify-between">
               <div>
                 <h4 className="font-semibold text-slate-200">{ritual.name}</h4>
                 <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
                   <Calendar className="h-3 w-3" />
                   {ritual.scheduleText}
                 </div>
               </div>
               {ritual.core && (
                 <span className="rounded bg-cyan-neon/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-neon border border-cyan-neon/20">
                   CORE
                 </span>
               )}
             </div>
             
             <div className="flex items-center gap-4 mt-4 pt-4 border-t border-white/5">
                <button 
                  onClick={() => onUpdateRitual(ritual.id, { participates: !ritual.participates })}
                  className={cn(
                    "flex items-center gap-1.5 text-xs font-medium transition-colors",
                    ritual.participates ? "text-cyan-neon" : "text-slate-500 hover:text-slate-300"
                  )}
                >
                  <Users className="h-3.5 w-3.5" />
                  {ritual.participates ? "Joining" : "Join"}
                </button>

                <button 
                  onClick={() => onUpdateRitual(ritual.id, { remind: !ritual.remind })}
                  className={cn(
                    "flex items-center gap-1.5 text-xs font-medium transition-colors",
                    ritual.remind ? "text-cyan-neon" : "text-slate-500 hover:text-slate-300"
                  )}
                >
                  <Bell className="h-3.5 w-3.5" />
                  Remind
                </button>

                <button 
                  onClick={() => onUpdateRitual(ritual.id, { muted: !ritual.muted })}
                  className={cn(
                    "flex items-center gap-1.5 text-xs font-medium transition-colors ml-auto",
                    ritual.muted ? "text-slate-200" : "text-slate-600 hover:text-slate-400"
                  )}
                >
                  <VolumeX className="h-3.5 w-3.5" />
                </button>
             </div>
          </div>
        ))}

        {rituals.length === 0 && (
          <div className="text-center py-8 text-slate-500 text-sm">
            No rituals defined yet.
          </div>
        )}
      </div>

      {isAdmin && (
        <GlowButton variant="outline" className="w-full justify-center text-xs" onClick={() => {
           // Simple mock add
           onAddRitual({
             id: `r-${Date.now()}`,
             name: "New Ritual",
             scheduleText: "TBD",
             core: false
           });
        }}>
          + Add Ritual
        </GlowButton>
      )}
    </div>
  );
}

function SettingsTab({
  syndicate,
  onUpdate
}: {
  syndicate: Syndicate;
  onUpdate: (changes: Partial<Syndicate>) => void;
}) {
  return (
    <div className="space-y-8">
      {/* Basics */}
      <div className="space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Basics</h3>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Syndicate Name</label>
            <input 
              type="text" 
              value={syndicate.name}
              onChange={(e) => onUpdate({ name: e.target.value })}
              className="w-full rounded bg-white/5 border border-white/10 px-3 py-2 text-sm text-white focus:border-cyan-neon/50 focus:outline-none focus:ring-1 focus:ring-cyan-neon/50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Purpose / Description</label>
            <textarea 
              value={syndicate.description}
              onChange={(e) => onUpdate({ description: e.target.value })}
              rows={3}
              className="w-full rounded bg-white/5 border border-white/10 px-3 py-2 text-sm text-white focus:border-cyan-neon/50 focus:outline-none focus:ring-1 focus:ring-cyan-neon/50 resize-none"
            />
          </div>
        </div>
      </div>

      {/* Access */}
      <div className="space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Access & Visibility</h3>
        <div className="space-y-2">
           <div className="flex gap-2 p-1 bg-white/5 rounded-lg">
             {["open", "request", "invite"].map(type => (
               <button
                 key={type}
                 onClick={() => onUpdate({ access: type as any })}
                 className={cn(
                   "flex-1 py-1.5 text-xs font-medium rounded capitalize transition-all",
                   syndicate.access === type 
                     ? "bg-slate-700 text-white shadow" 
                     : "text-slate-400 hover:text-slate-200"
                 )}
               >
                 {type}
               </button>
             ))}
           </div>
        </div>
        
        <div className="flex items-center justify-between py-2">
           <span className="text-sm text-slate-300">Publicly Discoverable</span>
           <button 
             onClick={() => onUpdate({ discoverable: !syndicate.discoverable })}
             aria-label="Toggle Discoverable"
             className={cn(
               "h-5 w-9 rounded-full relative transition-colors",
               syndicate.discoverable ? "bg-cyan-neon" : "bg-slate-700"
             )}
           >
             <div className={cn(
               "absolute top-1 bottom-1 w-3 rounded-full bg-white transition-all shadow-sm",
               syndicate.discoverable ? "right-1" : "left-1"
             )} />
           </button>
        </div>
      </div>

      {/* Danger */}
      <div className="pt-4 border-t border-white/5">
         <h3 className="text-xs font-bold uppercase tracking-wider text-red-400/80 mb-4">Danger Zone</h3>
         <button 
           onClick={() => onUpdate({ archived: !syndicate.archived })}
           className="flex items-center justify-center w-full rounded border border-red-500/20 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-400 hover:bg-red-500/20 transition-colors"
         >
           <Archive className="mr-2 h-4 w-4" />
           {syndicate.archived ? "Unarchive Syndicate" : "Archive Syndicate"}
         </button>
      </div>
    </div>
  );
}

