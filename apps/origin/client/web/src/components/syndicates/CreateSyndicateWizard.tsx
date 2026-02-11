import { cn } from "@/lib/utils";
import type { AccessType, Cadence, FocusTag, Syndicate } from "@/types/syndicates";
import { GlowButton } from "@backbay/glia";
import { Check, ChevronLeft, ChevronRight, Copy, X } from "lucide-react";
import { useState } from "react";
import { people } from "./data";

interface CreateSyndicateWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (syndicate: Partial<Syndicate>) => void;
  currentUserId: string;
}

export function CreateSyndicateWizard({
  isOpen,
  onClose,
  onCreate,
  currentUserId,
}: CreateSyndicateWizardProps) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState<Partial<Syndicate>>({
    name: "",
    description: "",
    focusTags: [],
    cadence: "Weekly",
    access: "request",
    timezoneBand: "Americas", // Default
    members: [],
    discoverable: true,
  });
  const [selectedInviteIds, setSelectedInviteIds] = useState<string[]>([]);

  if (!isOpen) return null;

  const handleNext = () => setStep((s) => s + 1);
  const handleBack = () => setStep((s) => s - 1);

  const handleSubmit = () => {
    // Construct final object
    const finalData = {
      ...formData,
      id: `s-${Date.now()}`,
      members: [
        { personId: currentUserId, role: "admin" } as const,
        ...selectedInviteIds.map(id => ({ personId: id, role: "member" } as const))
      ],
      activityLevel: 1.0, // New syndicates start hot
    };
    onCreate(finalData);
    // Reset
    setStep(1);
    setFormData({
      name: "",
      description: "",
      focusTags: [],
      cadence: "Weekly",
      access: "request",
      timezoneBand: "Americas",
      members: [],
      discoverable: true,
    });
    setSelectedInviteIds([]);
  };

  const toggleFocus = (tag: FocusTag) => {
    setFormData(prev => {
      const current = prev.focusTags || [];
      const next = current.includes(tag)
        ? current.filter(t => t !== tag)
        : [...current, tag];
      return { ...prev, focusTags: next };
    });
  };

  const toggleInvite = (id: string) => {
    setSelectedInviteIds(prev => 
      prev.includes(id) ? prev.filter(pid => pid !== id) : [...prev, id]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
      <div className="relative h-full w-[450px] bg-[#05080f] shadow-2xl border-l border-white/10 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/5">
          <div>
            <h2 className="text-xl font-display font-bold text-white">Create Syndicate</h2>
            <div className="flex items-center gap-2 mt-1">
              {[1, 2, 3].map((s) => (
                <div
                  key={s}
                  className={cn(
                    "h-1.5 w-8 rounded-full transition-colors",
                    s <= step ? "bg-cyan-neon" : "bg-white/10"
                  )}
                />
              ))}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8">
          {step === 1 && (
            <div className="space-y-8 animate-in slide-in-from-right-4 fade-in duration-300">
              <div className="space-y-4">
                <label className="block text-sm font-medium text-slate-300">Syndicate Name</label>
                <input
                  autoFocus
                  type="text"
                  placeholder="e.g. Deep Work Dojo"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full rounded-lg bg-white/5 border border-white/10 px-4 py-3 text-white placeholder:text-slate-600 focus:border-cyan-neon focus:outline-none focus:ring-1 focus:ring-cyan-neon"
                />
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-medium text-slate-300">Primary Focus</label>
                <div className="flex flex-wrap gap-2">
                  {(["Build", "Study", "Health", "Career", "Social"] as FocusTag[]).map(tag => (
                    <button
                      key={tag}
                      onClick={() => toggleFocus(tag)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                        formData.focusTags?.includes(tag)
                          ? "border-cyan-neon bg-cyan-neon/10 text-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.2)]"
                          : "border-white/10 bg-white/5 text-slate-400 hover:border-white/20"
                      )}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-medium text-slate-300">Access Control</label>
                <div className="grid grid-cols-3 gap-3">
                  {(["open", "request", "invite"] as AccessType[]).map(type => (
                    <button
                      key={type}
                      onClick={() => setFormData({ ...formData, access: type })}
                      className={cn(
                        "rounded-lg border px-3 py-3 text-center text-xs font-medium transition-all capitalize",
                        formData.access === type
                          ? "border-cyan-neon bg-cyan-neon/5 text-cyan-neon"
                          : "border-white/10 bg-white/5 text-slate-400 hover:border-white/20"
                      )}
                    >
                      {type === "invite" ? "Invite-Only" : type}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500">
                  {formData.access === "open" && "Anyone can join immediately."}
                  {formData.access === "request" && "Admins must approve new members."}
                  {formData.access === "invite" && "Only visible to members and invitees."}
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8 animate-in slide-in-from-right-4 fade-in duration-300">
              <div className="space-y-4">
                <label className="block text-sm font-medium text-slate-300">Mission / Purpose</label>
                <textarea
                  autoFocus
                  placeholder="What brings this group together?"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={4}
                  className="w-full rounded-lg bg-white/5 border border-white/10 px-4 py-3 text-white placeholder:text-slate-600 focus:border-cyan-neon focus:outline-none focus:ring-1 focus:ring-cyan-neon resize-none"
                />
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-medium text-slate-300">Ritual Cadence</label>
                <div className="grid grid-cols-3 gap-3">
                  {(["Daily", "Weekly", "Seasonal"] as Cadence[]).map(c => (
                    <button
                      key={c}
                      onClick={() => setFormData({ ...formData, cadence: c })}
                      className={cn(
                        "rounded-lg border px-3 py-3 text-center text-xs font-medium transition-all",
                        formData.cadence === c
                          ? "border-cyan-neon bg-cyan-neon/5 text-cyan-neon"
                          : "border-white/10 bg-white/5 text-slate-400 hover:border-white/20"
                      )}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                 <div className="flex items-center justify-between">
                    <label className="block text-sm font-medium text-slate-300">Attach Flagship Mission?</label>
                    <div className="text-xs text-slate-500 italic">Optional</div>
                 </div>
                 <select 
                   aria-label="Select Flagship Mission"
                   className="w-full rounded-lg bg-white/5 border border-white/10 px-4 py-3 text-white focus:border-cyan-neon focus:outline-none"
                   onChange={(e) => setFormData({ ...formData, anchorMissionName: e.target.value || undefined })}
                   defaultValue=""
                 >
                   <option value="">None</option>
                   <option value="Ship Resume V3">Ship Resume V3</option>
                   <option value="MCAT Mastery">MCAT Mastery</option>
                   <option value="Sleep Optimization">Sleep Optimization</option>
                 </select>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-8 animate-in slide-in-from-right-4 fade-in duration-300">
               <div className="space-y-4">
                <label className="block text-sm font-medium text-slate-300">Invite Members</label>
                <div className="space-y-2 max-h-[300px] overflow-y-auto">
                  {people.filter(p => p.id !== currentUserId).map(person => (
                    <div 
                      key={person.id}
                      onClick={() => toggleInvite(person.id)}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all",
                        selectedInviteIds.includes(person.id)
                          ? "border-cyan-neon bg-cyan-neon/10"
                          : "border-white/5 bg-white/5 hover:bg-white/10"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-slate-700 flex items-center justify-center text-xs text-white">
                          {person.initials}
                        </div>
                        <div>
                          <div className="text-sm font-medium text-slate-200">{person.name}</div>
                          <div className="text-[10px] text-slate-500">{person.primaryFocus}</div>
                        </div>
                      </div>
                      {selectedInviteIds.includes(person.id) && (
                        <Check className="h-4 w-4 text-cyan-neon" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg bg-cyan-neon/5 border border-cyan-neon/20 p-4">
                 <div className="text-xs font-medium text-cyan-neon mb-2">INVITE LINK PREVIEW</div>
                 <div className="flex items-center gap-2 bg-black/20 rounded p-2 text-xs text-slate-400 font-mono">
                   <span className="truncate flex-1">https://oos.app/join/preview-token-xyz</span>
                   <Copy className="h-3 w-3 cursor-pointer hover:text-white" />
                 </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-white/5 bg-[#05080f]">
          <div className="flex justify-between items-center">
            {step > 1 ? (
              <button
                onClick={handleBack}
                className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
              >
                <ChevronLeft className="h-4 w-4" /> Back
              </button>
            ) : (
              <div /> // Spacer
            )}

            {step < 3 ? (
              <GlowButton onClick={handleNext} disabled={!formData.name}>
                Next <ChevronRight className="ml-2 h-4 w-4" />
              </GlowButton>
            ) : (
              <GlowButton onClick={handleSubmit}>
                Create Syndicate
              </GlowButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

