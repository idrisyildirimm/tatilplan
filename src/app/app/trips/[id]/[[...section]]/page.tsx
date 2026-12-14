import { TripPage } from "@/components/trip/shell";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <TripPage id={(await params).id} />; }
