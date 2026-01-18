import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getSupabase, getAccessToken, isSupabaseConfigured } from '../lib/supabase';
import { get as apiGet, setAuthToken } from '../lib/api/client';

export interface User {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  clearanceLevel: number;
  walletAddress?: string;
  createdAt: number;
}

// Identity from BFF /me endpoint
export interface Identity {
  kind: 'user' | 'guest';
  userId: string;
  isGuest: boolean;
  role: string;
  email: string | null;
}

interface AuthState {
  user: User | null;
  token: string | null;           // Supabase JWT
  identity: Identity | null;      // BFF /me response
  isAuthenticated: boolean;
  isInitialized: boolean;
  isLoading: boolean;

  // Actions
  initializeSession: () => Promise<void>;
  loginWithSupabase: (email: string, password: string) => Promise<boolean>;
  login: (username: string, password: string) => Promise<boolean>;
  signup: (username: string, password: string, displayName: string) => Promise<boolean>;
  logout: () => void;
  updateProfile: (updates: Partial<Pick<User, 'displayName' | 'avatar'>>) => void;
  connectWallet: (address: string) => void;
  disconnectWallet: () => void;
}

// Generate user ID for local auth
const generateUserId = () => {
  return `OP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
};

// Generate a random wallet-style address for demo
const generateWalletAddress = () => {
  const chars = '0123456789abcdef';
  let address = '0x';
  for (let i = 0; i < 40; i++) {
    address += chars[Math.floor(Math.random() * chars.length)];
  }
  return address;
};

// Simulate API delay for local auth
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      identity: null,
      isAuthenticated: false,
      isInitialized: false,
      isLoading: false,

      initializeSession: async () => {
        const { isInitialized } = get();
        if (isInitialized) return;

        set({ isLoading: true });

        try {
          // Step 1: Try to get cached Supabase token
          if (isSupabaseConfigured()) {
            const token = await getAccessToken();
            if (token) {
              setAuthToken(token);
              set({ token });
            }
          }

          // Step 2: Fetch identity from BFF /me endpoint
          // This will either return authenticated user or create guest cookie
          const identity = await apiGet<Identity>('/me');

          // Step 3: Update state based on identity
          if (identity.kind === 'user' && !identity.isGuest) {
            set({
              identity,
              isAuthenticated: true,
              isInitialized: true,
              isLoading: false,
              user: {
                id: identity.userId,
                username: identity.email?.split('@')[0] ?? identity.userId,
                displayName: identity.email?.split('@')[0] ?? 'User',
                clearanceLevel: 3,
                createdAt: Date.now(),
              },
            });
          } else {
            // Guest identity - no authenticated user
            set({
              identity,
              isAuthenticated: false,
              isInitialized: true,
              isLoading: false,
              user: null,
              token: null,
            });
          }
        } catch (error) {
          console.error('[AuthStore] Failed to initialize session:', error);
          // Fall back to initialized but unauthenticated
          set({
            isInitialized: true,
            isLoading: false,
            isAuthenticated: false,
            identity: null,
          });
        }
      },

      loginWithSupabase: async (email: string, password: string) => {
        const supabase = getSupabase();
        if (!supabase) {
          console.warn('[AuthStore] Supabase not configured, falling back to local auth');
          return get().login(email, password);
        }

        set({ isLoading: true });

        try {
          const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password,
          });

          if (error || !data.session) {
            set({ isLoading: false });
            return false;
          }

          // Set the token for API requests
          setAuthToken(data.session.access_token);

          // Fetch fresh identity from BFF
          const identity = await apiGet<Identity>('/me');

          const user: User = {
            id: data.user.id,
            username: data.user.email?.split('@')[0] ?? data.user.id,
            displayName: data.user.user_metadata?.display_name ?? data.user.email?.split('@')[0] ?? 'User',
            clearanceLevel: 3,
            createdAt: new Date(data.user.created_at).getTime(),
          };

          set({
            user,
            token: data.session.access_token,
            identity,
            isAuthenticated: true,
            isLoading: false,
          });

          return true;
        } catch (error) {
          console.error('[AuthStore] Supabase login failed:', error);
          set({ isLoading: false });
          return false;
        }
      },

      login: async (username: string, password: string) => {
        set({ isLoading: true });

        // Simulate API call for local demo auth
        await delay(800);

        // For demo, accept any non-empty credentials
        if (username.trim() && password.trim()) {
          const user: User = {
            id: generateUserId(),
            username: username.toLowerCase().replace(/\s+/g, '_'),
            displayName: username,
            clearanceLevel: 3,
            createdAt: Date.now(),
          };

          set({
            user,
            isAuthenticated: true,
            isLoading: false,
            // Local auth doesn't have real identity
            identity: {
              kind: 'user',
              userId: user.id,
              isGuest: false,
              role: 'authenticated',
              email: null,
            },
          });
          return true;
        }

        set({ isLoading: false });
        return false;
      },

      signup: async (username: string, password: string, displayName: string) => {
        const supabase = getSupabase();

        if (supabase) {
          // Try Supabase signup
          set({ isLoading: true });

          try {
            const { data, error } = await supabase.auth.signUp({
              email: username,
              password,
              options: {
                data: { display_name: displayName },
              },
            });

            if (error || !data.user) {
              console.error('[AuthStore] Supabase signup failed:', error);
              // Fall through to local signup
            } else {
              // Successful Supabase signup
              const user: User = {
                id: data.user.id,
                username: username.split('@')[0],
                displayName: displayName || username.split('@')[0],
                clearanceLevel: 1,
                walletAddress: generateWalletAddress(),
                createdAt: Date.now(),
              };

              if (data.session) {
                setAuthToken(data.session.access_token);
                const identity = await apiGet<Identity>('/me');
                set({
                  user,
                  token: data.session.access_token,
                  identity,
                  isAuthenticated: true,
                  isLoading: false,
                });
              } else {
                // Email confirmation required
                set({
                  user,
                  isAuthenticated: false,
                  isLoading: false,
                });
              }
              return true;
            }
          } catch (error) {
            console.error('[AuthStore] Supabase signup error:', error);
          }
        }

        // Local demo signup fallback
        set({ isLoading: true });
        await delay(1000);

        if (username.trim() && password.trim()) {
          const user: User = {
            id: generateUserId(),
            username: username.toLowerCase().replace(/\s+/g, '_'),
            displayName: displayName || username,
            clearanceLevel: 1,
            walletAddress: generateWalletAddress(),
            createdAt: Date.now(),
          };

          set({
            user,
            isAuthenticated: true,
            isLoading: false,
            identity: {
              kind: 'user',
              userId: user.id,
              isGuest: false,
              role: 'authenticated',
              email: null,
            },
          });
          return true;
        }

        set({ isLoading: false });
        return false;
      },

      logout: () => {
        const supabase = getSupabase();
        if (supabase) {
          supabase.auth.signOut().catch(console.error);
        }

        setAuthToken(null);
        set({
          user: null,
          token: null,
          identity: null,
          isAuthenticated: false,
          isLoading: false,
        });
      },

      updateProfile: (updates) => {
        const { user } = get();
        if (!user) return;

        set({
          user: { ...user, ...updates },
        });
      },

      connectWallet: (address: string) => {
        const { user } = get();
        if (!user) return;

        set({
          user: { ...user, walletAddress: address },
        });
      },

      disconnectWallet: () => {
        const { user } = get();
        if (!user) return;

        set({
          user: { ...user, walletAddress: undefined },
        });
      },
    }),
    {
      name: 'backbay-auth',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);
