// Common types for the application

export interface ApiResponse<T = any> {
  status: 'success' | 'error';
  message?: string;
  data?: T;
}

export interface User {
  id: string;
  email: string;
  name: string;
  roles?: Role[];
  permissions?: Permission[];
}

export interface Role {
  role_id: number;
  role_name: string;
  description?: string;
}

export interface Permission {
  id: string;
  name: string;
  resource: string;
  action: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

