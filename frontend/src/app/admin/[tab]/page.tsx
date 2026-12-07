import AdminRoutePage from '@/components/AdminRoutePage';

export default async function AdminTabPage({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = await params;
  return <AdminRoutePage initialTab={tab}/>;
}
