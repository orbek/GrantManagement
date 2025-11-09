'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { WeeklyReports } from '@/components/admin/WeeklyReports';

export default function WeeklyReportsPage() {
  return (
    <AdminLayout title="Weekly Reports">
      <WeeklyReports />
    </AdminLayout>
  );
}
