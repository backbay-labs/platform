"""Mock data generators for development and demo purposes.

In production, these would be replaced with calls to the Glia API.
"""

import random
import time
import uuid
from typing import Literal

from .schemas import (
    CallToAction,
    CreateMissionProposalsMeta,
    CreateMissionProposalsOutput,
    GetConceptGraphMeta,
    GetConceptGraphOutput,
    GetProgressSummaryMeta,
    GetProgressSummaryOutput,
    GraphEdge,
    GraphNode,
    ListMistakeClustersMeta,
    ListMistakeClustersOutput,
    MissionProposal,
    MissionStep,
    MistakeCluster,
    ProgressStats,
    SampleCard,
    WeakConcept,
)

# Sample medical study tags
SAMPLE_TAGS = [
    "cardiology",
    "nephrology",
    "pulmonology",
    "neurology",
    "endocrinology",
    "gastroenterology",
    "hematology",
    "rheumatology",
    "infectious-disease",
    "pharmacology",
]

WEAK_CONCEPT_EVIDENCE = [
    "Missed 4 of last 6 reviews",
    "Average recall time 2x baseline",
    "3 consecutive lapses this week",
    "Confusion pattern with similar concepts",
    "Knowledge decay detected",
]


def generate_progress_summary(
    timeframe: Literal["today", "7d", "30d"],
    deck_ids: list[int] | None = None,
) -> tuple[GetProgressSummaryOutput, GetProgressSummaryMeta]:
    """Generate mock progress summary data."""
    # Scale stats by timeframe
    multiplier = {"today": 1, "7d": 7, "30d": 30}[timeframe]

    reviews = random.randint(20, 50) * multiplier
    minutes = random.randint(15, 45) * multiplier
    streak_days = random.randint(1, 45)

    stats = ProgressStats(reviews=reviews, minutes=minutes, streakDays=streak_days)

    # Generate weak concepts
    num_weak = random.randint(2, 5)
    weak_tags = random.sample(SAMPLE_TAGS, num_weak)
    weakest = [
        WeakConcept(
            tag=tag,
            score=round(random.uniform(0.3, 0.6), 2),
            evidence=random.choice(WEAK_CONCEPT_EVIDENCE),
        )
        for tag in weak_tags
    ]
    weakest.sort(key=lambda x: x.score)

    # Generate headline
    if reviews > 100:
        headline = f"🔥 Strong week! {reviews} reviews across {len(SAMPLE_TAGS)} topics."
    elif streak_days > 7:
        headline = f"📈 {streak_days}-day streak! Keep pushing on {weakest[0].tag}."
    else:
        headline = f"📊 {reviews} reviews in {minutes} min. Focus on {weakest[0].tag} next."

    # Generate CTAs
    recommended_next = [
        CallToAction(
            label=f"Drill {weakest[0].tag}",
            action="create_mission",
            args={"focusTags": [weakest[0].tag], "timeBudgetMin": 15},
        ),
        CallToAction(
            label="Quick Review (10 min)",
            action="create_mission",
            args={"timeBudgetMin": 10, "mood": "chill"},
        ),
    ]
    if len(weakest) > 2:
        recommended_next.append(
            CallToAction(
                label="Deep Focus Session",
                action="create_mission",
                args={"focusTags": [w.tag for w in weakest[:3]], "timeBudgetMin": 45},
            )
        )

    output = GetProgressSummaryOutput(
        headline=headline,
        stats=stats,
        weakest=weakest[:5],
        recommendedNext=recommended_next[:3],
    )

    # Generate meta (chart data for widget)
    days = {"today": 1, "7d": 7, "30d": 30}[timeframe]
    chart_data = [
        {
            "date": f"2024-12-{15 - i:02d}",
            "reviews": random.randint(10, 60),
            "minutes": random.randint(10, 50),
        }
        for i in range(days)
    ]

    meta = GetProgressSummaryMeta(
        chartData=chart_data,
        scoreDistribution={"0-20": 5, "20-40": 12, "40-60": 25, "60-80": 35, "80-100": 23},
        allTags=SAMPLE_TAGS,
    )

    return output, meta


def generate_mistake_clusters(
    timeframe: Literal["7d", "30d"],
    limit: int = 10,
) -> tuple[ListMistakeClustersOutput, ListMistakeClustersMeta]:
    """Generate mock mistake cluster data."""
    cluster_themes = [
        ("Drug Interactions", "Confusion between similar medication interactions"),
        ("Electrolyte Imbalances", "Mixing up hyper/hypo symptoms"),
        ("Cardiac Rhythms", "ECG pattern recognition errors"),
        ("Renal Calculations", "GFR and clearance formula mistakes"),
        ("Acid-Base", "Compensation vs primary disorder confusion"),
        ("Autoimmune Patterns", "Overlapping antibody associations"),
        ("Antibiotic Selection", "Spectrum coverage gaps"),
        ("Hormone Feedback", "Positive vs negative feedback loops"),
    ]

    num_clusters = min(limit, len(cluster_themes))
    selected = random.sample(cluster_themes, num_clusters)

    clusters = [
        MistakeCluster(
            id=f"cluster_{i}",
            title=title,
            count=random.randint(3, 15),
            summary=summary,
        )
        for i, (title, summary) in enumerate(selected)
    ]
    clusters.sort(key=lambda x: x.count, reverse=True)

    output = ListMistakeClustersOutput(clusters=clusters[:limit])

    # Generate sample cards for meta
    sample_cards: dict[str, list[SampleCard]] = {}
    for cluster in clusters:
        sample_cards[cluster.id] = [
            SampleCard(
                cardId=f"card_{uuid.uuid4().hex[:8]}",
                question=f"Sample question about {cluster.title.lower()}?",
                answer=f"The answer involves understanding {cluster.title.lower()}...",
                lastMistakeAt="2024-12-14T10:30:00Z",
            )
            for _ in range(min(3, cluster.count))
        ]

    meta = ListMistakeClustersMeta(sampleCards=sample_cards)

    return output, meta


def generate_mission_proposals(
    time_budget_min: int,
    focus_tags: list[str] | None = None,
    mood: Literal["chill", "locked_in"] | None = None,
    difficulty: Literal["mixed", "hard"] | None = None,
) -> tuple[CreateMissionProposalsOutput, CreateMissionProposalsMeta]:
    """Generate mock mission proposals."""
    proposals: list[MissionProposal] = []
    tags = focus_tags or random.sample(SAMPLE_TAGS, 3)

    # Proposal 1: Balanced review
    if time_budget_min >= 15:
        steps1 = [
            MissionStep(label="Warm-up: Easy cards", min=5, kind="review"),
            MissionStep(label=f"Focus: {tags[0]}", min=min(15, time_budget_min - 10), kind="drill"),
            MissionStep(label="Cool-down reflection", min=5, kind="reflect"),
        ]
        proposals.append(
            MissionProposal(
                id=f"prop_{uuid.uuid4().hex[:8]}",
                title="Balanced Review",
                durationMin=sum(s.min for s in steps1),
                steps=steps1,
                whyThis="Covers your weakest area with proper warm-up and reflection.",
            )
        )

    # Proposal 2: Intensive drill (if locked_in or hard)
    if time_budget_min >= 20 and (mood == "locked_in" or difficulty == "hard"):
        drill_time = min(30, time_budget_min - 5)
        challenge_tag = tags[1] if len(tags) > 1 else tags[0]
        steps2 = [
            MissionStep(label=f"Deep drill: {tags[0]}", min=drill_time // 2, kind="drill"),
            MissionStep(label=f"Challenge: {challenge_tag}", min=drill_time // 2, kind="drill"),
            MissionStep(label="Pattern analysis", min=5, kind="reflect"),
        ]
        proposals.append(
            MissionProposal(
                id=f"prop_{uuid.uuid4().hex[:8]}",
                title="Intensive Drill",
                durationMin=sum(s.min for s in steps2),
                steps=steps2,
                whyThis="High-intensity focus on your problem areas. No fluff.",
            )
        )

    # Proposal 3: Quick hits (if chill or short time)
    if time_budget_min >= 10:
        quick_time = min(15, time_budget_min)
        steps3 = [
            MissionStep(label="Speed review: mixed", min=quick_time - 2, kind="review"),
            MissionStep(label="Quick wins", min=2, kind="reflect"),
        ]
        proposals.append(
            MissionProposal(
                id=f"prop_{uuid.uuid4().hex[:8]}",
                title="Quick Hits",
                durationMin=sum(s.min for s in steps3),
                steps=steps3,
                whyThis="Low-pressure review to maintain momentum.",
            )
        )

    # Proposal 4: Spaced retrieval (longer sessions)
    if time_budget_min >= 30:
        steps4 = [
            MissionStep(label="Overdue cards", min=10, kind="review"),
            MissionStep(label=f"Weak spot: {tags[0]}", min=10, kind="drill"),
            MissionStep(label="New material preview", min=5, kind="review"),
            MissionStep(label="Synthesis reflection", min=5, kind="reflect"),
        ]
        proposals.append(
            MissionProposal(
                id=f"prop_{uuid.uuid4().hex[:8]}",
                title="Spaced Retrieval",
                durationMin=sum(s.min for s in steps4),
                steps=steps4,
                whyThis="Optimized for long-term retention with spacing effect.",
            )
        )

    output = CreateMissionProposalsOutput(proposals=proposals[:4])

    meta = CreateMissionProposalsMeta(
        userContext={
            "lastSession": "2024-12-14T18:00:00Z",
            "currentStreak": 12,
            "energyEstimate": mood or "unknown",
        }
    )

    return output, meta


def commit_mission(proposal_id: str) -> tuple[str, int]:
    """Commit a mission proposal, returning (run_id, started_at)."""
    run_id = f"run_{uuid.uuid4().hex[:12]}"
    started_at = int(time.time())
    return run_id, started_at


def generate_concept_graph(
    scope: Literal["focus", "full"],
    focus_tags: list[str] | None = None,
) -> tuple[GetConceptGraphOutput, GetConceptGraphMeta]:
    """Generate mock concept graph data."""
    tags = focus_tags if scope == "focus" and focus_tags else SAMPLE_TAGS

    nodes = [
        GraphNode(
            id=f"node_{i}",
            label=tag,
            score=round(random.uniform(0.4, 0.95), 2),
            reviewCount=random.randint(10, 200),
        )
        for i, tag in enumerate(tags)
    ]

    # Generate some edges (connections between related concepts)
    edges: list[GraphEdge] = []
    for i in range(len(nodes) - 1):
        if random.random() > 0.4:  # 60% chance of edge
            edges.append(
                GraphEdge(
                    source=nodes[i].id,
                    target=nodes[i + 1].id,
                    weight=round(random.uniform(0.3, 0.9), 2),
                )
            )

    nodes_sorted = sorted(nodes, key=lambda n: n.score)

    output = GetConceptGraphOutput(
        summary=f"Graph shows {len(nodes)} concepts with {len(edges)} connections.",
        nodeCount=len(nodes),
        edgeCount=len(edges),
        strongestConcept=nodes_sorted[-1].label,
        weakestConcept=nodes_sorted[0].label,
    )

    meta = GetConceptGraphMeta(nodes=nodes, edges=edges)

    return output, meta


# Store for in-flight proposals (in production, this would be Redis/DB)
_proposal_store: dict[str, MissionProposal] = {}


def store_proposals(proposals: list[MissionProposal]) -> None:
    """Store proposals for later retrieval during commit."""
    for p in proposals:
        _proposal_store[p.id] = p


def get_proposal(proposal_id: str) -> MissionProposal | None:
    """Retrieve a stored proposal by ID."""
    return _proposal_store.get(proposal_id)
