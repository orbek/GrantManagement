'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { REEFSAttendanceReport } from '@/components/admin/REEFSAttendanceReport';

export default function REEFSAttendanceReportPage() {
  return (
    <AdminLayout title="REEFS Attendance Report">
      <REEFSAttendanceReport />
    </AdminLayout>
  );
}
