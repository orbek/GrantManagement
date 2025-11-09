// Base API Service for calling Python services via Azure Functions
import { ApiError } from '@/types';

export class BaseApiService {
  protected baseURL: string;
  protected functionKey: string;
  protected authToken: string | null = null;

  constructor() {
    this.baseURL = process.env.NEXT_PUBLIC_AZURE_FUNCTION_URL || '';
    this.functionKey = process.env.NEXT_PUBLIC_AZURE_FUNCTION_KEY || '';
    
    if (!this.baseURL) {
      console.error('NEXT_PUBLIC_AZURE_FUNCTION_URL is not defined');
    }
  }

  setAuthToken(token: string | null) {
    this.authToken = token;
  }

  getAuthToken(): string | null {
    return this.authToken;
  }

  /**
   * Call a Python service function via Azure Functions
   * This maintains compatibility with your existing admin_service.py, user_service.py, tutor_service.py
   */
  protected async callPythonService<T>(action: string, payload: any): Promise<T> {
    const url = `${this.baseURL}/api/function_app?code=${this.functionKey}`;
    
    console.log('🔌 Calling Python Service:', {
      action,
      url: this.baseURL,
      hasKey: !!this.functionKey,
      payload
    });
    
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };

    if (this.authToken) {
      headers['Authorization'] = `Bearer ${this.authToken}`;
    }

    try {
      const requestBody = { action, payload };
      console.log('📤 Request:', requestBody);
      
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
      });

      console.log('📥 Response status:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Error response:', errorText);
        
        // Try to parse as JSON to extract a meaningful error message
        let errorMessage = errorText || `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorJson = JSON.parse(errorText);
          errorMessage = errorJson.message || errorJson.error || errorMessage;
        } catch {
          // If not JSON, use the error text as-is
        }
        
        throw new ApiError(response.status, errorMessage);
      }

      const data = await response.json();
      console.log('✅ Response data:', data);
      return data as T;
    } catch (error) {
      console.error('💥 API call failed:', error);
      
      if (error instanceof ApiError) {
        throw error;
      }
      
      if (error instanceof Error) {
        throw new ApiError(500, error.message);
      }
      
      throw new ApiError(500, 'An unknown error occurred');
    }
  }

  /**
   * Helper method for handling Python service responses
   * Many Python services return { status: 'success' | 'error', ...data }
   */
  protected async callPythonServiceWithStatus<T>(action: string, payload: any): Promise<T> {
    const response = await this.callPythonService<any>(action, payload);
    
    if (response.status === 'error') {
      throw new ApiError(400, response.message || 'Operation failed');
    }
    
    return response as T;
  }
}

