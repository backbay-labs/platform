import { PodBoardClient } from "./PodBoardClient";

export default function PodBoardPage({ params }: { params: { podId: string } }) {
  return <PodBoardClient podId={params.podId} />;
}

