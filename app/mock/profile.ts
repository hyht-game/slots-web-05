export type ProfileViewMode = 'draft' | 'verified'

export interface ProfileSocialConnection {
  id: 'google' | 'facebook'
  label: string
  connected: boolean
}

export interface ProfileMockData {
  accountId: string
  vipIconLevel: number
  vipTitle: string
  vipProgressLabel: string
  vipProgressPercent: number
  basicInfoVerified: boolean
  passwordSet: boolean
  username: string
  firstName: string
  lastName: string
  address: string
  city: string
  country: string
  state: string
  zipCode: string
  birthMonth: string
  birthDay: string
  birthYear: string
  email: string
  phone: string
  emailVerified: boolean
  phoneVerified: boolean
  socialConnections: ProfileSocialConnection[]
}

export const PROFILE_DRAFT: ProfileMockData = {
  accountId: '',
  vipIconLevel: 0,
  vipTitle: 'VIP Level',
  vipProgressLabel: '0/50',
  vipProgressPercent: 0,
  basicInfoVerified: false,
  passwordSet: false,
  username: '',
  firstName: '',
  lastName: '',
  address: '',
  city: '',
  country: '',
  state: '',
  zipCode: '',
  birthMonth: '',
  birthDay: '',
  birthYear: '',
  email: '',
  phone: '',
  emailVerified: false,
  phoneVerified: false,
  socialConnections: [
    { id: 'google', label: 'Google', connected: false },
    { id: 'facebook', label: 'Facebook', connected: false },
  ],
}

export const PROFILE_VERIFIED: ProfileMockData = {
  accountId: '',
  vipIconLevel: 0,
  vipTitle: 'VIP Level',
  vipProgressLabel: '0/50',
  vipProgressPercent: 0,
  basicInfoVerified: false,
  passwordSet: false,
  username: '',
  firstName: '',
  lastName: '',
  address: '',
  city: '',
  country: '',
  state: '',
  zipCode: '',
  birthMonth: '',
  birthDay: '',
  birthYear: '',
  email: '',
  phone: '',
  emailVerified: false,
  phoneVerified: false,
  socialConnections: [
    { id: 'google', label: 'Google', connected: false },
    { id: 'facebook', label: 'Facebook', connected: false },
  ],
}
