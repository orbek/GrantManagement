'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { FeedbackAnalytics } from '@/components/admin/FeedbackAnalytics';

export default function FeedbackAnalyticsPage() {
  return (
    <AdminLayout title="Feedback Analytics">
      <FeedbackAnalytics />
    </AdminLayout>
  );
}
