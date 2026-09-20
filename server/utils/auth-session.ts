import type { User } from '~/mock/user'

const AUTH_USER_DEFAULTS: User = {
  avatar: '',
  balance: 0,
  country: '',
  email: '',
  id: '',
  joinedAt: '',
  username: '',
}

export interface AuthSessionResponse {
  authMethod: 'google' | 'password' | 'register'
  expiresIn: number
  token: string
  tokenType: 'Bearer'
  user: User
}

export function getBodyString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export function createMockAuthUser(email: string, displayName = ''): User {
  const safeEmail = email || 'player@spinbison.com'
  const fallbackName = safeEmail.split('@')[0] || 'Player'
  const username = displayName || fallbackName

  return {
    ...AUTH_USER_DEFAULTS,
    id: `user-${safeEmail.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    username,
    email: safeEmail,
    avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(username)}`,
  }
}

export function createAuthSession(
  authMethod: AuthSessionResponse['authMethod'],
  user: User,
): AuthSessionResponse {
  // 临时 token 只用于前端联调；真实项目应由后端签发并设置过期策略。
  const token = [
    'hyht',
    authMethod,
    Date.now().toString(36),
    Math.random().toString(36).slice(2),
  ].join('.')

  return {
    authMethod,
    expiresIn: 3600,
    token,
    tokenType: 'Bearer',
    user,
  }
}
