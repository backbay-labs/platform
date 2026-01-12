/**
 * WorkOrderCreationForm - Multi-step form for creating work orders
 */

import { useState, useCallback } from "react";
import { useWorkOrders } from "../WorkOrderContext";
import type {
  WorkOrderFormData,
  MilestoneFormData,
  WorkOrderCategory,
} from "../types";

interface WorkOrderCreationFormProps {
  onCancel: () => void;
}

const CATEGORIES: Array<{ value: WorkOrderCategory; label: string; description: string }> = [
  { value: "3d_asset", label: "3D Asset", description: "Models, textures, animations" },
  { value: "world_building", label: "World Building", description: "Levels, environments" },
  { value: "code", label: "Code", description: "Features, fixes, integrations" },
  { value: "content", label: "Content", description: "Writing, docs, media" },
  { value: "research", label: "Research", description: "Analysis, reports, data" },
  { value: "ai_training", label: "AI Training", description: "Datasets, fine-tuning" },
  { value: "testing", label: "Testing", description: "QA, test suites" },
  { value: "other", label: "Other", description: "Everything else" },
];

const DURATION_OPTIONS = [
  { value: "1-3 days", label: "1-3 days" },
  { value: "1 week", label: "1 week" },
  { value: "2 weeks", label: "2 weeks" },
  { value: "1 month", label: "1 month" },
  { value: "2+ months", label: "2+ months" },
];

const INITIAL_MILESTONE: MilestoneFormData = {
  title: "",
  description: "",
  deliverables: [""],
  verifierRequirements: [{ type: "manual", description: "" }],
  amountCents: 0,
};

export function WorkOrderCreationForm({ onCancel }: WorkOrderCreationFormProps) {
  const { createOrder, selectOrder, setView, formatPrice, state } = useWorkOrders();
  const { loading } = state;

  const [step, setStep] = useState<"details" | "milestones" | "review">("details");
  const [formData, setFormData] = useState<Partial<WorkOrderFormData>>({
    title: "",
    description: "",
    category: undefined,
    tags: [],
    budgetCents: 10000,
    estimatedDuration: "1 week",
    milestones: [{ ...INITIAL_MILESTONE }],
  });
  const [tagInput, setTagInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  // ─────────────────────────────────────────────────────────────
  // Form handlers
  // ─────────────────────────────────────────────────────────────

  const updateField = useCallback(<K extends keyof WorkOrderFormData>(
    field: K,
    value: WorkOrderFormData[K]
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  }, []);

  const addTag = useCallback(() => {
    const tag = tagInput.trim().toLowerCase();
    if (tag && !formData.tags?.includes(tag)) {
      updateField("tags", [...(formData.tags ?? []), tag]);
    }
    setTagInput("");
  }, [tagInput, formData.tags, updateField]);

  const removeTag = useCallback((tag: string) => {
    updateField("tags", formData.tags?.filter((t) => t !== tag) ?? []);
  }, [formData.tags, updateField]);

  const updateMilestone = useCallback(<K extends keyof MilestoneFormData>(
    index: number,
    field: K,
    value: MilestoneFormData[K]
  ) => {
    setFormData((prev) => ({
      ...prev,
      milestones: prev.milestones?.map((m, i) =>
        i === index ? { ...m, [field]: value } : m
      ),
    }));
  }, []);

  const addMilestone = useCallback(() => {
    setFormData((prev) => ({
      ...prev,
      milestones: [...(prev.milestones ?? []), { ...INITIAL_MILESTONE }],
    }));
  }, []);

  const removeMilestone = useCallback((index: number) => {
    setFormData((prev) => ({
      ...prev,
      milestones: prev.milestones?.filter((_, i) => i !== index),
    }));
  }, []);

  const addDeliverable = useCallback((milestoneIndex: number) => {
    setFormData((prev) => ({
      ...prev,
      milestones: prev.milestones?.map((m, i) =>
        i === milestoneIndex
          ? { ...m, deliverables: [...m.deliverables, ""] }
          : m
      ),
    }));
  }, []);

  const updateDeliverable = useCallback((
    milestoneIndex: number,
    deliverableIndex: number,
    value: string
  ) => {
    setFormData((prev) => ({
      ...prev,
      milestones: prev.milestones?.map((m, i) =>
        i === milestoneIndex
          ? {
              ...m,
              deliverables: m.deliverables.map((d, j) =>
                j === deliverableIndex ? value : d
              ),
            }
          : m
      ),
    }));
  }, []);

  const removeDeliverable = useCallback((milestoneIndex: number, deliverableIndex: number) => {
    setFormData((prev) => ({
      ...prev,
      milestones: prev.milestones?.map((m, i) =>
        i === milestoneIndex
          ? { ...m, deliverables: m.deliverables.filter((_, j) => j !== deliverableIndex) }
          : m
      ),
    }));
  }, []);

  // ─────────────────────────────────────────────────────────────
  // Navigation
  // ─────────────────────────────────────────────────────────────

  const canProceedToMilestones = Boolean(
    formData.title?.trim() &&
    formData.description?.trim() &&
    formData.category &&
    formData.budgetCents &&
    formData.estimatedDuration
  );

  const canProceedToReview = Boolean(
    formData.milestones?.length &&
    formData.milestones.every((m) =>
      m.title.trim() &&
      m.description.trim() &&
      m.deliverables.filter((d) => d.trim()).length > 0 &&
      m.amountCents > 0
    )
  );

  const handleNext = useCallback(() => {
    if (step === "details" && canProceedToMilestones) {
      setStep("milestones");
    } else if (step === "milestones" && canProceedToReview) {
      setStep("review");
    }
  }, [step, canProceedToMilestones, canProceedToReview]);

  const handleBack = useCallback(() => {
    if (step === "milestones") setStep("details");
    if (step === "review") setStep("milestones");
  }, [step]);

  // ─────────────────────────────────────────────────────────────
  // Submit
  // ─────────────────────────────────────────────────────────────

  const handleSubmit = useCallback(async () => {
    setError(null);
    try {
      // Validate and clean data
      const cleanedMilestones = formData.milestones!.map((m) => ({
        ...m,
        deliverables: m.deliverables.filter((d) => d.trim()),
        verifierRequirements: m.verifierRequirements.filter((v) => v.description.trim()),
      }));

      const completeData: WorkOrderFormData = {
        title: formData.title!,
        description: formData.description!,
        category: formData.category!,
        tags: formData.tags ?? [],
        budgetCents: formData.budgetCents!,
        estimatedDuration: formData.estimatedDuration!,
        deadline: formData.deadline,
        milestones: cleanedMilestones,
        paymentMethod: "stripe",
      };

      const order = await createOrder(completeData);
      await selectOrder(order.id);
      setView("detail");
    } catch (err) {
      setError(String(err));
    }
  }, [formData, createOrder, selectOrder, setView]);

  // ─────────────────────────────────────────────────────────────
  // Calculate totals
  // ─────────────────────────────────────────────────────────────

  const milestoneTotalCents = formData.milestones?.reduce(
    (sum, m) => sum + m.amountCents,
    0
  ) ?? 0;

  // ─────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────

  return (
    <div className="work-order-creation">
      <header className="creation-header">
        <button className="back-btn" onClick={onCancel}>
          ← Cancel
        </button>
        <h1>Create Work Order</h1>

        {/* Progress indicator */}
        <div className="creation-progress">
          <div className={`progress-step ${step === "details" ? "active" : ""} ${step !== "details" ? "completed" : ""}`}>
            <span className="step-number">1</span>
            <span className="step-label">Details</span>
          </div>
          <div className="progress-line" />
          <div className={`progress-step ${step === "milestones" ? "active" : ""} ${step === "review" ? "completed" : ""}`}>
            <span className="step-number">2</span>
            <span className="step-label">Milestones</span>
          </div>
          <div className="progress-line" />
          <div className={`progress-step ${step === "review" ? "active" : ""}`}>
            <span className="step-number">3</span>
            <span className="step-label">Review</span>
          </div>
        </div>
      </header>

      {error && (
        <div className="creation-error">
          <p>{error}</p>
          <button onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      <div className="creation-content">
        {/* Step 1: Details */}
        {step === "details" && (
          <div className="step-content details-step">
            <div className="form-group">
              <label htmlFor="title">Title *</label>
              <input
                id="title"
                type="text"
                value={formData.title ?? ""}
                onChange={(e) => updateField("title", e.target.value)}
                placeholder="e.g., Low-poly Medieval Castle Asset"
              />
            </div>

            <div className="form-group">
              <label htmlFor="description">Description *</label>
              <textarea
                id="description"
                value={formData.description ?? ""}
                onChange={(e) => updateField("description", e.target.value)}
                placeholder="Describe the work you need done in detail..."
                rows={5}
              />
            </div>

            <div className="form-group">
              <label>Category *</label>
              <div className="category-grid">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    className={`category-option ${formData.category === cat.value ? "selected" : ""}`}
                    onClick={() => updateField("category", cat.value)}
                  >
                    <span className="cat-label">{cat.label}</span>
                    <span className="cat-desc">{cat.description}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="budget">Budget (USD) *</label>
                <div className="input-with-prefix">
                  <span className="prefix">$</span>
                  <input
                    id="budget"
                    type="number"
                    min="1"
                    step="1"
                    value={(formData.budgetCents ?? 0) / 100}
                    onChange={(e) => updateField("budgetCents", Math.round(parseFloat(e.target.value) * 100))}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="duration">Estimated Duration *</label>
                <select
                  id="duration"
                  value={formData.estimatedDuration ?? ""}
                  onChange={(e) => updateField("estimatedDuration", e.target.value)}
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="deadline">Deadline (optional)</label>
              <input
                id="deadline"
                type="date"
                value={formData.deadline ?? ""}
                onChange={(e) => updateField("deadline", e.target.value || undefined)}
                min={new Date().toISOString().split("T")[0]}
              />
            </div>

            <div className="form-group">
              <label>Tags</label>
              <div className="tags-input">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTag())}
                  placeholder="Add tags..."
                />
                <button type="button" onClick={addTag} className="add-tag-btn">
                  +
                </button>
              </div>
              {formData.tags && formData.tags.length > 0 && (
                <div className="tags-list">
                  {formData.tags.map((tag) => (
                    <span key={tag} className="tag">
                      {tag}
                      <button onClick={() => removeTag(tag)}>×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 2: Milestones */}
        {step === "milestones" && (
          <div className="step-content milestones-step">
            <div className="milestones-header">
              <p>
                Define the milestones for your work order. Each milestone should have
                clear deliverables and verification criteria.
              </p>
              <div className="budget-tracker">
                <span>Allocated: {formatPrice(milestoneTotalCents)}</span>
                <span>Budget: {formatPrice(formData.budgetCents ?? 0)}</span>
                <span className={milestoneTotalCents > (formData.budgetCents ?? 0) ? "over-budget" : ""}>
                  Remaining: {formatPrice((formData.budgetCents ?? 0) - milestoneTotalCents)}
                </span>
              </div>
            </div>

            {formData.milestones?.map((milestone, index) => (
              <div key={index} className="milestone-form">
                <div className="milestone-form-header">
                  <h3>Milestone {index + 1}</h3>
                  {formData.milestones!.length > 1 && (
                    <button
                      type="button"
                      className="remove-milestone-btn"
                      onClick={() => removeMilestone(index)}
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="form-group">
                  <label>Title *</label>
                  <input
                    type="text"
                    value={milestone.title}
                    onChange={(e) => updateMilestone(index, "title", e.target.value)}
                    placeholder="e.g., Blockout & Base Mesh"
                  />
                </div>

                <div className="form-group">
                  <label>Description *</label>
                  <textarea
                    value={milestone.description}
                    onChange={(e) => updateMilestone(index, "description", e.target.value)}
                    placeholder="Describe what this milestone includes..."
                    rows={3}
                  />
                </div>

                <div className="form-group">
                  <label>Deliverables *</label>
                  {milestone.deliverables.map((deliverable, dIndex) => (
                    <div key={dIndex} className="deliverable-input">
                      <input
                        type="text"
                        value={deliverable}
                        onChange={(e) => updateDeliverable(index, dIndex, e.target.value)}
                        placeholder="e.g., GLB file with 3 LOD levels"
                      />
                      {milestone.deliverables.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeDeliverable(index, dIndex)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="add-deliverable-btn"
                    onClick={() => addDeliverable(index)}
                  >
                    + Add Deliverable
                  </button>
                </div>

                <div className="form-group">
                  <label>Payment for this milestone *</label>
                  <div className="input-with-prefix">
                    <span className="prefix">$</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={milestone.amountCents / 100}
                      onChange={(e) =>
                        updateMilestone(
                          index,
                          "amountCents",
                          Math.round(parseFloat(e.target.value) * 100)
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            ))}

            <button type="button" className="add-milestone-btn" onClick={addMilestone}>
              + Add Milestone
            </button>
          </div>
        )}

        {/* Step 3: Review */}
        {step === "review" && (
          <div className="step-content review-step">
            <h2>Review Your Work Order</h2>

            <div className="review-section">
              <h3>Details</h3>
              <dl className="review-details">
                <dt>Title</dt>
                <dd>{formData.title}</dd>
                <dt>Category</dt>
                <dd>{CATEGORIES.find((c) => c.value === formData.category)?.label}</dd>
                <dt>Budget</dt>
                <dd>{formatPrice(formData.budgetCents ?? 0)}</dd>
                <dt>Duration</dt>
                <dd>{formData.estimatedDuration}</dd>
                {formData.deadline && (
                  <>
                    <dt>Deadline</dt>
                    <dd>{new Date(formData.deadline).toLocaleDateString()}</dd>
                  </>
                )}
              </dl>
              <div className="review-description">
                <h4>Description</h4>
                <p>{formData.description}</p>
              </div>
            </div>

            <div className="review-section">
              <h3>Milestones ({formData.milestones?.length})</h3>
              {formData.milestones?.map((m, i) => (
                <div key={i} className="review-milestone">
                  <h4>
                    {i + 1}. {m.title}
                    <span className="milestone-amount">{formatPrice(m.amountCents)}</span>
                  </h4>
                  <p>{m.description}</p>
                  <ul>
                    {m.deliverables.filter((d) => d.trim()).map((d, j) => (
                      <li key={j}>{d}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer navigation */}
      <footer className="creation-footer">
        {step !== "details" && (
          <button type="button" className="back-btn" onClick={handleBack}>
            Back
          </button>
        )}

        {step === "details" && (
          <button
            type="button"
            className="next-btn"
            onClick={handleNext}
            disabled={!canProceedToMilestones}
          >
            Next: Milestones
          </button>
        )}

        {step === "milestones" && (
          <button
            type="button"
            className="next-btn"
            onClick={handleNext}
            disabled={!canProceedToReview}
          >
            Next: Review
          </button>
        )}

        {step === "review" && (
          <button
            type="button"
            className="submit-btn"
            onClick={handleSubmit}
            disabled={loading.action}
          >
            {loading.action ? "Creating..." : "Create Work Order"}
          </button>
        )}
      </footer>
    </div>
  );
}
