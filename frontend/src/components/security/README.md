# Password Security Components

This directory contains security-related components for password management and migration.

## PasswordChangeModal

A reusable modal component for forcing users to change their passwords when they login with legacy passwords.

### Features

- ✅ Real-time password strength indicator
- ✅ Visual feedback for all password requirements
- ✅ Show/hide password toggle
- ✅ Password confirmation validation
- ✅ Enforces password complexity rules (8+ chars, uppercase, lowercase, digit, symbol)
- ✅ Prevents reusing current password
- ✅ Loading states and error handling
- ✅ Responsive design with Material-UI

### Usage

#### Basic Usage (Admin Login)

```typescript
import { useState } from 'react';
import { PasswordChangeModal } from '@/components/security';
import { adminApi } from '@/services/api/adminApi';
import { useRouter } from 'next/navigation';

function AdminLoginPage() {
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [userInfo, setUserInfo] = useState<any>(null);
  const router = useRouter();

  const handleLogin = async (email: string, password: string) => {
    const response = await adminApi.adminLogin({ email, password });

    if (response.status === 'success') {
      setUserInfo(response);

      // Check if password migration is required
      if (response.password_migration_required || response.is_temporary_password) {
        setShowPasswordModal(true);
      } else {
        // Proceed with normal login flow
        router.push('/admin');
      }
    }
  };

  const handlePasswordChanged = async (newPassword: string) => {
    if (!userInfo) return;

    try {
      await adminApi.changePassword(
        userInfo.user_id,
        currentPassword, // You'll need to store this from login
        newPassword
      );

      setShowPasswordModal(false);
      router.push('/admin');
    } catch (error) {
      throw error; // PasswordChangeModal will handle the error display
    }
  };

  return (
    <>
      {/* Your login form */}

      <PasswordChangeModal
        open={showPasswordModal}
        onPasswordChanged={handlePasswordChanged}
        userEmail={userInfo?.email || ''}
        requireCurrentPassword={false} // User just logged in
        title="Password Update Required"
        description="For security reasons, you must update your password to continue."
      />
    </>
  );
}
```

#### Advanced Usage (With Current Password)

```typescript
<PasswordChangeModal
  open={showModal}
  onClose={() => setShowModal(false)} // Allow closing
  onPasswordChanged={handlePasswordChanged}
  userEmail={user.email}
  requireCurrentPassword={true} // Require current password input
  currentPasswordHash={currentPasswordHash}
  title="Change Your Password"
  description="Please enter your current password and choose a new password."
/>
```

### Props

| Prop | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `open` | boolean | Yes | - | Controls modal visibility |
| `onPasswordChanged` | `(newPassword: string) => Promise<void>` | Yes | - | Callback when password is changed |
| `userEmail` | string | Yes | - | User's email address to display |
| `onClose` | `() => void` | No | undefined | Callback to close modal (if provided, shows Cancel button) |
| `requireCurrentPassword` | boolean | No | false | Whether to require current password input |
| `currentPasswordHash` | string | No | undefined | Current password hash for validation |
| `title` | string | No | "Password Update Required" | Modal title |
| `description` | string | No | "For security reasons..." | Modal description |

### Password Requirements

The component enforces the following password requirements (matching backend validation):

- ✅ At least 8 characters long
- ✅ At least one uppercase letter (A-Z)
- ✅ At least one lowercase letter (a-z)
- ✅ At least one digit (0-9)
- ✅ At least one symbol (!@#$%^&* etc.)

### Backend Integration

The component is designed to work with the updated backend API that:

1. Accepts plain text passwords for validation
2. Validates password strength on the server
3. Hashes passwords with bcrypt (12 rounds)
4. Returns appropriate error messages

#### Backend API Example

```python
def change_password(payload, cursor, conn):
    user_id = payload.get("user_id")
    current_password_hash = payload.get("current_password_hash")
    new_password = payload.get("new_password")  # Plain text for validation

    # Validate password strength
    is_strong, error_message = validate_password_strength(new_password)
    if not is_strong:
        return error_response(error_message)

    # Hash with bcrypt
    final_password_hash = hash_password_bcrypt(new_password)

    # Update password
    cursor.execute(
        "UPDATE users SET password_hash = ?, password_migration_required = 0 WHERE user_id = ?",
        (final_password_hash, user_id)
    )
    conn.commit()

    return success_response("Password changed successfully")
```

### Security Notes

1. **Plain Text Transmission**: The new password is sent as plain text over HTTPS. This is secure because:
   - HTTPS encrypts all data in transit
   - Backend validates password strength before storage
   - Backend immediately hashes password with bcrypt

2. **Password Migration**: Users with old SHA-256 passwords can still login. The backend:
   - Detects legacy hash format
   - Sets `password_migration_required=true` in login response
   - Frontend shows this modal to force password change
   - After change, password is stored as bcrypt

3. **Client-Side Validation**: The component validates password requirements in real-time for better UX, but backend validation is the source of truth.

### Styling

The component uses Material-UI's theming system and will automatically adapt to your app's theme. All colors, typography, and spacing follow Material Design guidelines.

### Accessibility

- ✅ Keyboard navigation support
- ✅ Screen reader friendly
- ✅ Clear error messages
- ✅ Focus management
- ✅ ARIA labels on all interactive elements

## Related Utilities

- `/utils/passwordUtils.ts` - Password validation and hashing utilities
- `/services/api/adminApi.ts` - API service with `changePassword` method
- `/services/api/tutorApi.ts` - Tutor-specific password change methods

## Migration Guide

### For Admins

When you login for the first time after the security update:

1. Login with your existing password
2. System will detect you're using an old password
3. Modal will appear prompting you to create a new password
4. Enter a strong password meeting all requirements
5. Your password will be securely hashed and stored
6. Future logins will use the new secure bcrypt hash

### For Tutors

Same process as admins, but through the tutor login portal.

## Testing

```typescript
// Example test
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PasswordChangeModal } from './PasswordChangeModal';

test('validates password requirements', async () => {
  const onPasswordChanged = jest.fn();

  render(
    <PasswordChangeModal
      open={true}
      onPasswordChanged={onPasswordChanged}
      userEmail="test@example.com"
    />
  );

  const newPasswordInput = screen.getByLabelText(/new password/i);
  const confirmPasswordInput = screen.getByLabelText(/confirm new password/i);

  // Enter weak password
  fireEvent.change(newPasswordInput, { target: { value: 'weak' } });
  expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();

  // Enter strong password
  fireEvent.change(newPasswordInput, { target: { value: 'Test123!' } });
  fireEvent.change(confirmPasswordInput, { target: { value: 'Test123!' } });

  const submitButton = screen.getByRole('button', { name: /update password/i });
  expect(submitButton).not.toBeDisabled();
});
```

## Support

For issues or questions, please contact the development team or create an issue in the project repository.
