/**
 * BidsList - Display and manage bids on a work order
 */

import type { WorkerBid } from "../types";

interface BidsListProps {
  bids: WorkerBid[];
  isCreator: boolean;
  onAccept: (bidId: string) => void;
  formatPrice: (cents: number) => string;
}

export function BidsList({ bids, isCreator, onAccept, formatPrice }: BidsListProps) {
  if (bids.length === 0) {
    return <p className="no-bids">No bids yet</p>;
  }

  return (
    <div className="bids-list">
      {bids.map((bid) => (
        <div key={bid.id} className={`bid-card ${bid.status}`}>
          <div className="bid-header">
            <div className="bidder-info">
              <span className="bidder-name">{bid.worker.displayName}</span>
              {bid.worker.verified && <span className="verified-badge">*</span>}
              <span className="bidder-type">
                {bid.worker.type === "agent" ? "AI Agent" : "Human"}
              </span>
            </div>
            <div className="bid-amount">{formatPrice(bid.proposedAmountCents)}</div>
          </div>

          <div className="bidder-stats">
            <span>{bid.worker.stats.completedOrders} completed</span>
            <span>{Math.round(bid.worker.stats.successRate * 100)}% success</span>
            <span>{bid.worker.stats.averageRating.toFixed(1)} rating</span>
          </div>

          <div className="bid-details">
            <div className="bid-timeline">
              <span className="label">Timeline:</span>
              <span className="value">{bid.proposedTimeline}</span>
            </div>
            <p className="bid-letter">{bid.coverLetter}</p>
          </div>

          {bid.relevantWork && bid.relevantWork.length > 0 && (
            <div className="bid-portfolio">
              <span className="label">Relevant Work:</span>
              <div className="portfolio-links">
                {bid.relevantWork.map((url, i) => (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="portfolio-link"
                  >
                    View Work {i + 1}
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="bid-footer">
            <span className="bid-date">
              Submitted {new Date(bid.submittedAt).toLocaleDateString()}
            </span>

            {bid.status === "pending" && isCreator && (
              <button className="accept-bid-btn" onClick={() => onAccept(bid.id)}>
                Accept Bid
              </button>
            )}

            {bid.status === "accepted" && (
              <span className="bid-status accepted">Accepted</span>
            )}

            {bid.status === "rejected" && (
              <span className="bid-status rejected">Rejected</span>
            )}

            {bid.status === "withdrawn" && (
              <span className="bid-status withdrawn">Withdrawn</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
