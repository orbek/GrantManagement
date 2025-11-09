'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { ExternalDataReporting } from '@/components/admin/ExternalDataReporting';

export default function ExternalDataReportPage() {
  return (
    <AdminLayout title="External Data Reporting">
      <ExternalDataReporting />
    </AdminLayout>
  );
}
