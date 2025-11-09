'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { EventAttendanceReport } from '@/components/admin/EventAttendanceReport';

export default function EventAttendanceReportPage() {
  return (
    <AdminLayout title="Event Attendance Report">
      <EventAttendanceReport />
    </AdminLayout>
  );
}
