<script setup lang="ts">
import { MAIL_ENABLED } from '~/constants/mail'
import { onBeforeUnmount } from 'vue'
import { DEFAULT_VIP_TIER_LIST } from '~/config/vip'
import {
  containsChineseText,
  getCountryLabel,
  getStateLabel,
  isValidUsZipCode,
  normalizeCountryCode,
  normalizeStateCode,
  PROFILE_COUNTRY_OPTIONS,
  PROFILE_STATE_OPTIONS,
} from '~/lib/profile-location'
import { PROFILE_DRAFT, PROFILE_VERIFIED, type ProfileMockData, type ProfileSocialConnection } from '~/mock/profile'
import type { User } from '~/mock/user'

definePageMeta({ layout: 'default' })

const route = useRoute()
const brand = useBrand()
const { toast } = useToast()
const { openAuthModal } = useAuthModal()
const { $openSupportChat } = useNuxtApp()
const { setPageScrollLocked } = usePageScrollLock()
const { authMethod, authUserKey, changePassword, changePasswordPending, logout, mergeAuthUserPatch, refreshUserProfile, user } = useAuth()
const { playerVip, playerVipLoadingUserKey, playerVipUserKey, refreshPlayerVip } = usePlayerHall()
const { updatePayoutProfile, updatePayoutProfilePending } = usePlayerProfile()
const { remoteConfig } = useRemoteConfig()
const hasMounted = ref(false)
const hydratedUser = computed(() => hasMounted.value ? user.value : null)
const hydratedAuthMethod = computed(() => hasMounted.value ? authMethod.value : null)

type MobileProfileView =
  | 'overview'
  | 'basic-info'
  | 'password'
  | 'social-connect'

type ProfileSectionKey = Exclude<MobileProfileView, 'overview'>

interface ProfileSectionMeta {
  key: ProfileSectionKey
  title: string
  desktopStatus?: string
  mobileStatus?: string
}

interface MobileSelectOption {
  label: string
  value: string
}

type MobileSelectField = 'country' | 'state' | 'birthMonth' | 'birthDay' | 'birthYear'

const profileMode = computed<'draft' | 'verified'>(() => route.query.mode === 'verified' ? 'verified' : 'draft')
const fallbackProfile = computed<ProfileMockData>(() => profileMode.value === 'draft' ? PROFILE_DRAFT : PROFILE_VERIFIED)
const isDraft = computed(() => !hydratedUser.value && profileMode.value === 'draft')
const profile = computed<ProfileMockData>(() => {
  if (!hydratedUser.value) return fallbackProfile.value
  return createProfileFromUser(hydratedUser.value, fallbackProfile.value)
})
const isGoogleAccount = computed(() => hydratedAuthMethod.value === 'google')
const isEmailAccount = computed(() => hydratedAuthMethod.value === 'password' || hydratedAuthMethod.value === 'register')
const isPasswordSet = computed(() => profile.value.passwordSet)
const isPasswordSetupMode = computed(() => !profile.value.passwordSet)
const passwordSetupUnavailableMessage = 'Password setup is not available for this account.'
const isMobileLogoutPending = ref(false)
const isMobileSupportPending = ref(false)
const { counts: mailCounts, openMailBox } = usePlayerMail()
const mailNotificationCount = computed(() => Math.max(mailCounts.value.unread, mailCounts.value.claimable))
const mailNotificationLabel = computed(() => mailNotificationCount.value > 99 ? '99+' : String(mailNotificationCount.value))
const supportUnreadCount = useState('support-chat-unread-count', () => 0)
const supportUnreadLabel = computed(() => supportUnreadCount.value > 99 ? '99+' : String(supportUnreadCount.value))
const showMobileLogoutConfirm = ref(false)

const countryPlaceholder = 'Country'
const statePlaceholder = 'State'
const monthPlaceholder = 'Month'
const dayPlaceholder = 'Day'
const yearPlaceholder = 'Year'
const countryOptions = PROFILE_COUNTRY_OPTIONS
const stateOptions = PROFILE_STATE_OPTIONS
const countryMobileOptions = countryOptions.map(option => ({ label: option.label, value: option.code }))
const stateMobileOptions = stateOptions.map(option => ({ label: option.label, value: option.code }))
const monthOptions = [
  monthPlaceholder,
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const dayOptions = [
  dayPlaceholder,
  ...Array.from({ length: 31 }, (_, index) => String(index + 1).padStart(2, '0')),
]
// Keep DOB years dynamic so the year list stays current.
const maxBirthYear = new Date().getFullYear()
const minBirthYear = 1900
const yearOptions = [
  yearPlaceholder,
  ...Array.from({ length: Math.max(0, maxBirthYear - minBirthYear + 1) }, (_, index) => String(maxBirthYear - index)),
]
const firstMonthOption = computed(() => monthOptions[0] || monthPlaceholder)
const firstDayOption = computed(() => dayOptions[0] || dayPlaceholder)
const firstYearOption = computed(() => yearOptions[0] || yearPlaceholder)

const vipTierList = computed(() => hasMounted.value && remoteConfig.value.vipTierList.length ? remoteConfig.value.vipTierList : DEFAULT_VIP_TIER_LIST)
const maxVipLevel = computed(() => vipTierList.value[vipTierList.value.length - 1]?.level ?? 0)
const currentUserVipKey = computed(() => hasMounted.value ? authUserKey.value : '')
const hasLoadedCurrentVipInfo = computed(() => Boolean(
  currentUserVipKey.value &&
  playerVipUserKey.value === currentUserVipKey.value &&
  typeof playerVip.value?.lv === 'number',
))
const profileVipSnapshot = shallowRef<{
  userKey: string
  iconLevel: number
  progressLabel: string
  progressPercent: number
} | null>(null)
const profileVipTierName = computed(() => `VIP${Math.min(10, Math.max(1, profile.value.vipIconLevel + 1))}`)
const profileAccountIdLabel = computed(() => profile.value.accountId || '-')

function normalizeSelectValue(value: string | undefined, options: string[], fallback: string) {
  const normalizedValue = value?.trim()
  if (!normalizedValue) return fallback

  const matchedOption = options.find(option => option.toLowerCase() === normalizedValue.toLowerCase())
  return matchedOption || fallback
}

function resolveBool(value: boolean | undefined, fallback = false) {
  return typeof value === 'boolean' ? value : fallback
}

function userHasProvider(currentUser: User, provider: string) {
  return currentUser.authProviders?.some(item => item.toLowerCase().includes(provider)) ?? false
}

function normalizeVipLevel(level: number | undefined) {
  if (typeof level !== 'number' || !Number.isFinite(level)) return 0
  return Math.min(maxVipLevel.value, Math.max(0, Math.trunc(level)))
}

function createVipProgress(level: number, currentExp: number | undefined, fallback: ProfileMockData) {
  const safeLevel = normalizeVipLevel(level)
  const currentTier = vipTierList.value.find(tier => tier.level === safeLevel) ?? vipTierList.value[0]
  const nextTier = vipTierList.value.find(tier => tier.level === safeLevel + 1) ?? null
  const progressMax = currentTier?.nextExp ?? 0
  const safeCurrentExp = typeof currentExp === 'number' && Number.isFinite(currentExp) ? currentExp : 0

  if (!nextTier || progressMax <= 0) {
    return {
      label: 'MAX',
      percent: 100,
    }
  }

  const progressValue = Math.min(Math.max(safeCurrentExp, 0), progressMax)

  return {
    label: `${progressValue}/${progressMax}`,
    percent: Math.min(100, Math.max(0, (progressValue / progressMax) * 100)),
  }
}

function createProfileFromUser(currentUser: User, fallback: ProfileMockData): ProfileMockData {
  const hasUserEmail = Boolean(currentUser.email?.trim())
  const emailVerified = hasUserEmail || resolveBool(currentUser.emailVerified, false)
  const phoneVerified = resolveBool(currentUser.phoneVerified, false)
  const googleConnected = resolveBool(currentUser.googleConnected, authMethod.value === 'google' || userHasProvider(currentUser, 'google'))
  const facebookConnected = resolveBool(currentUser.facebookConnected, userHasProvider(currentUser, 'facebook'))
  const passwordSet = resolveBool(
    currentUser.passwordSet,
    authMethod.value === 'password' || authMethod.value === 'register' || userHasProvider(currentUser, 'password') || userHasProvider(currentUser, 'email'),
  )
  const basicInfoVerified = resolveBool(
    currentUser.basicInfoVerified,
    Boolean(currentUser.username && currentUser.country && currentUser.state && currentUser.zipCode && currentUser.birthMonth && currentUser.birthDay && currentUser.birthYear),
  )
  const cachedVip = profileVipSnapshot.value?.userKey === currentUserVipKey.value
    ? profileVipSnapshot.value
    : null
  const vipIconLevel = hasLoadedCurrentVipInfo.value
    ? normalizeVipLevel(playerVip.value?.lv)
    : cachedVip?.iconLevel ?? normalizeVipLevel(fallback.vipIconLevel)
  const vipProgress = hasLoadedCurrentVipInfo.value
    ? createVipProgress(vipIconLevel, playerVip.value?.currentExp, fallback)
    : {
        label: cachedVip?.progressLabel ?? fallback.vipProgressLabel,
        percent: cachedVip?.progressPercent ?? fallback.vipProgressPercent,
      }

  return {
    ...fallback,
    accountId: currentUser.accountId || currentUser.id || fallback.accountId,
    vipIconLevel,
    vipProgressLabel: vipProgress.label,
    vipProgressPercent: vipProgress.percent,
    basicInfoVerified,
    passwordSet,
    username: currentUser.username || '',
    firstName: currentUser.firstName || '',
    lastName: currentUser.lastName || '',
    address: currentUser.address || '',
    city: currentUser.city || '',
    country: currentUser.country || '',
    state: currentUser.state || '',
    zipCode: currentUser.zipCode || '',
    birthMonth: currentUser.birthMonth || '',
    birthDay: currentUser.birthDay || '',
    birthYear: currentUser.birthYear || '',
    email: currentUser.email || '',
    phone: currentUser.phone || '',
    emailVerified,
    phoneVerified,
    socialConnections: [
      { id: 'google', label: 'Google', connected: googleConnected },
      // { id: 'facebook', label: 'Facebook', connected: facebookConnected },
    ],
  }
}

const basicInfoForm = reactive({
  username: '',
  firstName: '',
  lastName: '',
  address: '',
  city: '',
  country: '',
  state: '',
  zipCode: '',
  birthMonth: firstMonthOption.value,
  birthDay: firstDayOption.value,
  birthYear: firstYearOption.value,
})

const emailForm = reactive({
  email: '',
})

const phoneForm = reactive({
  phone: '',
})

const passwordForm = reactive({
  password: '',
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const basicInfoErrors = reactive({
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
})

const passwordErrors = reactive({
  password: '',
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

function levelIconPath(level: number) {
  const normalizedLevel = Math.min(9, Math.max(0, Math.trunc(level)))
  return `/images/vip/level-icon/v${normalizedLevel + 1}.webp`
}

async function loadProfileVipInfo(userKey: string) {
  if (playerVipUserKey.value === userKey || playerVipLoadingUserKey.value === userKey) return

  try {
    await refreshPlayerVip({ silent: true, userKey })
  } catch {
    // 个人中心保留默认 VIP 展示，避免接口偶发失败时段位区域永久 Loading。
  }
}

async function copyText(value: string, label: string) {
  if (!value.trim()) {
    toast(`${label} is unavailable.`, 'info')
    return
  }

  try {
    if (!import.meta.client) {
      return
    }

    if (navigator.clipboard) {
      await navigator.clipboard.writeText(value)
      toast(`${label} copied successfully.`, 'success')
      return
    }

    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()

    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)

    if (copied) {
      toast(`${label} copied successfully.`, 'success')
      return
    }
  } catch {
    toast(`Failed to copy ${label}.`, 'error')
    return
  }

  toast(`Failed to copy ${label}.`, 'error')
}

async function openMobileSupportChat() {
  if (isMobileSupportPending.value) return

  if (!user.value) {
    openAuthModal('register')
    return
  }

  isMobileSupportPending.value = true

  try {
    await $openSupportChat()
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Support chat is unavailable. Please try again later.', 'error')
  } finally {
    isMobileSupportPending.value = false
  }
}

function socialIconPath(id: ProfileSocialConnection['id']) {
  return id === 'google' ? '/icons/icon-google.svg' : '/icons/icon-facebook.svg'
}

function mobileSectionIconPath(key: ProfileSectionKey) {
  if (key === 'password') return '/images/profile/icon-password.svg'
  if (key === 'social-connect') return '/images/profile/icon-contact.svg'
  return '/images/profile/icon-basic_info.svg'
}

function resetBasicInfoErrors() {
  basicInfoErrors.username = ''
  basicInfoErrors.firstName = ''
  basicInfoErrors.lastName = ''
  basicInfoErrors.address = ''
  basicInfoErrors.city = ''
  basicInfoErrors.country = ''
  basicInfoErrors.state = ''
  basicInfoErrors.zipCode = ''
  basicInfoErrors.birthMonth = ''
  basicInfoErrors.birthDay = ''
  basicInfoErrors.birthYear = ''
  basicInfoErrors.email = ''
  basicInfoErrors.phone = ''
}

function resetPasswordErrors() {
  passwordErrors.password = ''
  passwordErrors.currentPassword = ''
  passwordErrors.newPassword = ''
  passwordErrors.confirmPassword = ''
}

function firstSectionError(errors: Record<string, string>) {
  return Object.values(errors).find(Boolean) || ''
}

function isPlaceholder(value: string, fallback: string) {
  return !value.trim() || value === fallback
}

function isValidProfileOption(value: string, options: { code: string }[]) {
  return options.some(option => option.code === value)
}

function validateBasicInfoSection() {
  resetBasicInfoErrors()

  if (!basicInfoForm.firstName.trim()) {
    basicInfoErrors.firstName = 'Please enter first name.'
  }

  if (!basicInfoForm.lastName.trim()) {
    basicInfoErrors.lastName = 'Please enter last name.'
  }

  if (!emailForm.email.trim()) {
    basicInfoErrors.email = 'Please enter email.'
  }

  if (!phoneForm.phone.trim()) {
    basicInfoErrors.phone = 'Please enter phone number.'
  }

  if (!basicInfoForm.address.trim()) {
    basicInfoErrors.address = 'Please enter address.'
  } else if (containsChineseText(basicInfoForm.address)) {
    basicInfoErrors.address = 'Address cannot contain Chinese characters.'
  }

  if (!basicInfoForm.city.trim()) {
    basicInfoErrors.city = 'Please enter city.'
  } else if (containsChineseText(basicInfoForm.city)) {
    basicInfoErrors.city = 'City cannot contain Chinese characters.'
  }

  if (!isValidProfileOption(basicInfoForm.country, countryOptions)) {
    basicInfoErrors.country = 'Please choose your country.'
  }

  if (!isValidProfileOption(basicInfoForm.state, stateOptions)) {
    basicInfoErrors.state = 'Please choose your state.'
  }

  if (!basicInfoForm.zipCode.trim()) {
    basicInfoErrors.zipCode = 'Please enter zip code.'
  } else if (!isValidUsZipCode(basicInfoForm.zipCode)) {
    basicInfoErrors.zipCode = 'Please enter a valid US ZIP code.'
  }

  if (isPlaceholder(basicInfoForm?.birthMonth || '', monthOptions?.[0] || '')) {
    basicInfoErrors.birthMonth = 'Please select month.'
  }

  if (isPlaceholder(basicInfoForm?.birthDay || '', dayOptions?.[0] || '')) {
    basicInfoErrors.birthDay = 'Please select day.'
  }

  if (isPlaceholder(basicInfoForm?.birthYear || '', yearOptions?.[0] || '')) {
    basicInfoErrors.birthYear = 'Please select year.'
  }

  return !firstSectionError(basicInfoErrors)
}

function createDateOfBirthValue() {
  const monthIndex = monthOptions.indexOf(basicInfoForm?.birthMonth || '')
  if (monthIndex <= 0) return ''

  return `${basicInfoForm?.birthYear || ''}-${String(monthIndex).padStart(2, '0')}-${basicInfoForm?.birthDay}`
}

function validatePasswordModule() {
  resetPasswordErrors()

  if (isPasswordSetupMode.value) {
    if (!passwordForm.password.trim()) {
      passwordErrors.password = 'Please enter password.'
    } else if (passwordForm.password.trim().length < 6) {
      passwordErrors.password = 'Password must be at least 6 characters.'
    }

    if (!passwordForm.confirmPassword.trim()) {
      passwordErrors.confirmPassword = 'Please confirm password.'
    } else if (passwordForm.password !== passwordForm.confirmPassword) {
      passwordErrors.confirmPassword = 'Passwords do not match.'
    }
  } else {
    if (!passwordForm.currentPassword.trim()) {
      passwordErrors.currentPassword = 'Please enter current password.'
    }

    if (!passwordForm.newPassword.trim()) {
      passwordErrors.newPassword = 'Please enter new password.'
    } else if (passwordForm.newPassword.trim().length < 6) {
      passwordErrors.newPassword = 'New password must be at least 6 characters.'
    }

    if (!passwordForm.confirmPassword.trim()) {
      passwordErrors.confirmPassword = 'Please confirm new password.'
    } else if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      passwordErrors.confirmPassword = 'Passwords do not match.'
    }
  }

  return !firstSectionError(passwordErrors)
}

async function submitBasicInfo() {
  if (updatePayoutProfilePending.value) return
  if (!validateBasicInfoSection()) {
    toast(firstSectionError(basicInfoErrors), 'error')
    return
  }

  try {
    const result = await updatePayoutProfile({
      address: basicInfoForm.address.trim(),
      city: basicInfoForm.city.trim(),
      country: basicInfoForm.country,
      date_of_birth: createDateOfBirthValue(),
      email: emailForm.email.trim(),
      first_name: basicInfoForm.firstName.trim(),
      last_name: basicInfoForm.lastName.trim(),
      phone: phoneForm.phone.trim(),
      state: basicInfoForm.state,
      zip_code: basicInfoForm.zipCode.trim(),
    })
    mergeAuthUserPatch({
      address: basicInfoForm.address.trim(),
      basicInfoVerified: true,
      birthDay: basicInfoForm.birthDay,
      birthMonth: basicInfoForm.birthMonth,
      birthYear: basicInfoForm.birthYear,
      city: basicInfoForm.city.trim(),
      country: basicInfoForm.country,
      email: emailForm.email.trim(),
      firstName: basicInfoForm.firstName.trim(),
      lastName: basicInfoForm.lastName.trim(),
      payoutProfileUpdatedAt: result?.updated_at !== undefined ? String(result.updated_at) : String(Date.now()),
      phone: phoneForm.phone.trim(),
      state: basicInfoForm.state,
      zipCode: basicInfoForm.zipCode.trim(),
      username: profile.value.username,
    })
    await refreshUserProfile({ force: true, silent: true })
    resetBasicInfoErrors()
    toast('Profile updated successfully.', 'success')
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to update profile.', 'error')
  }
}

async function submitPassword() {
  if (changePasswordPending.value) return
  if (!validatePasswordModule()) {
    toast(firstSectionError(passwordErrors), 'error')
    return
  }

  if (isPasswordSetupMode.value) {
    toast('Password setup is not available for this account.', 'info')
    return
  }

  try {
    await changePassword({
      newPassword: passwordForm.newPassword,
      oldPassword: passwordForm.currentPassword,
    })
    passwordForm.currentPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
    resetPasswordErrors()
    toast('Password changed successfully.', 'success')
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to change password.', 'error')
  }
}

const profileAccountSyncKey = computed(() => currentUserVipKey.value)
const profileBasicInfoSyncKey = computed(() => [
  profileAccountSyncKey.value,
  profile.value.username,
  profile.value.firstName,
  profile.value.lastName,
  profile.value.address,
  profile.value.city,
  profile.value.country,
  profile.value.state,
  profile.value.zipCode,
  profile.value.birthMonth,
  profile.value.birthDay,
  profile.value.birthYear,
].join('|'))
const profileContactSyncKey = computed(() => [
  profileAccountSyncKey.value,
  profile.value.email,
  profile.value.phone,
].join('|'))
const profilePasswordSyncKey = computed(() => [
  profileAccountSyncKey.value,
  profile.value.passwordSet ? 'set' : 'unset',
].join('|'))

watch(
  [currentUserVipKey, playerVipUserKey, () => playerVip.value?.lv, () => playerVip.value?.currentExp, vipTierList],
  () => {
    if (!currentUserVipKey.value || !hasLoadedCurrentVipInfo.value) return

    const iconLevel = normalizeVipLevel(playerVip.value?.lv)
    const progress = createVipProgress(iconLevel, playerVip.value?.currentExp, fallbackProfile.value)
    profileVipSnapshot.value = {
      userKey: currentUserVipKey.value,
      iconLevel,
      progressLabel: progress.label,
      progressPercent: progress.percent,
    }
  },
  { immediate: true },
)

watch(
  currentUserVipKey,
  (userKey) => {
    if (!userKey) return
    void loadProfileVipInfo(userKey)
  },
  { immediate: true },
)

watch(
  profileBasicInfoSyncKey,
  () => {
    basicInfoForm.username = profile.value.username
    basicInfoForm.firstName = profile.value.firstName
    basicInfoForm.lastName = profile.value.lastName
    basicInfoForm.address = profile.value.address
    basicInfoForm.city = profile.value.city
    basicInfoForm.country = normalizeCountryCode(profile.value.country)
    basicInfoForm.state = normalizeStateCode(profile.value.state)
    basicInfoForm.zipCode = profile.value.zipCode
    basicInfoForm.birthMonth = normalizeSelectValue(profile.value.birthMonth, monthOptions, firstMonthOption.value)
    basicInfoForm.birthDay = normalizeSelectValue(profile.value.birthDay, dayOptions, firstDayOption.value)
    basicInfoForm.birthYear = normalizeSelectValue(profile.value.birthYear, yearOptions, firstYearOption.value)
    resetBasicInfoErrors()
  },
  { immediate: true },
)

watch(
  profileContactSyncKey,
  () => {
    emailForm.email = profile.value.email
    phoneForm.phone = profile.value.phone
  },
  { immediate: true },
)

watch(
  profilePasswordSyncKey,
  () => {
    passwordForm.password = ''
    passwordForm.currentPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
    resetPasswordErrors()
  },
  { immediate: true },
)

const mobileProfileView = ref<MobileProfileView>('overview')
const mobileSelectField = ref<MobileSelectField | null>(null)
const profileSectionConfig = computed<Record<ProfileSectionKey, ProfileSectionMeta>>(() => ({
  'basic-info': {
    key: 'basic-info',
    title: 'Basic Info',
  },
  password: {
    key: 'password',
    title: 'Password',
    desktopStatus: isPasswordSet.value ? 'Already Set' : '',
    mobileStatus: isPasswordSet.value ? 'Already Set' : '',
  },
  'social-connect': {
    key: 'social-connect',
    title: 'Social Connect',
  },
}))
const profileMobileOverviewSections = computed(() => {
  const sections = [
    profileSectionConfig.value['basic-info'],
  ]

  if (showDesktopPassword.value) {
    sections.push(profileSectionConfig.value.password)
  }

  if (!isEmailAccount.value) {
    sections.push(profileSectionConfig.value['social-connect'])
  }

  return sections
})
const visibleSocialConnections = computed(() => {
  if (isEmailAccount.value) return []
  return profile.value.socialConnections.filter(social => social.id !== 'facebook')
})
const profileMobileMainSections = computed(() => (
  profileMobileOverviewSections.value.filter(section => section.key !== 'social-connect')
))
const showMobileSocialConnect = computed(() => visibleSocialConnections.value.length > 0)
const showDesktopPassword = computed(() => !isGoogleAccount.value)
const showDesktopSocialConnect = computed(() => visibleSocialConnections.value.length > 0)
const showDesktopStandalonePassword = computed(() => showDesktopPassword.value)
const isMobileSocialExpanded = computed(() => mobileProfileView.value === 'social-connect')
const activeMobileSection = computed(() => (
  mobileProfileView.value === 'overview'
    ? null
    : profileSectionConfig.value[mobileProfileView.value]
))
const activeMobileSelect = computed(() => {
  if (mobileSelectField.value === 'country') {
    const label = getCountryLabel(basicInfoForm.country)
    return {
      field: 'country' as const,
      title: 'Country',
      options: countryMobileOptions,
      displayValue: label,
      value: basicInfoForm.country,
      placeholder: countryPlaceholder,
    }
  }

  if (mobileSelectField.value === 'state') {
    const label = getStateLabel(basicInfoForm.state)
    return {
      field: 'state' as const,
      title: 'State',
      options: stateMobileOptions,
      displayValue: label,
      value: basicInfoForm.state,
      placeholder: statePlaceholder,
    }
  }

  if (mobileSelectField.value === 'birthMonth') {
    return {
      field: 'birthMonth' as const,
      title: 'Month',
      options: monthOptions.map(option => ({ label: option, value: option })),
      displayValue: basicInfoForm.birthMonth,
      value: basicInfoForm.birthMonth,
    }
  }

  if (mobileSelectField.value === 'birthDay') {
    return {
      field: 'birthDay' as const,
      title: 'Day',
      options: dayOptions.map(option => ({ label: option, value: option })),
      displayValue: basicInfoForm.birthDay,
      value: basicInfoForm.birthDay,
    }
  }

  if (mobileSelectField.value === 'birthYear') {
    return {
      field: 'birthYear' as const,
      title: 'Year',
      options: yearOptions.map(option => ({ label: option, value: option })),
      displayValue: basicInfoForm.birthYear,
      value: basicInfoForm.birthYear,
    }
  }

  return null
})
const mobileProfileTitle = computed(() => {
  return activeMobileSection.value?.title || 'Profile'
})

function openMobileProfileView(view: Exclude<MobileProfileView, 'overview'>) {
  if (view === 'social-connect') {
    mobileProfileView.value = mobileProfileView.value === 'social-connect' ? 'overview' : 'social-connect'
    return
  }

  mobileProfileView.value = view
}

function closeMobileProfileView() {
  mobileProfileView.value = 'overview'
}

function openMobileSelect(field: MobileSelectField) {
  mobileSelectField.value = field
}

function closeMobileSelect() {
  mobileSelectField.value = null
}

function applyMobileSelect(value: string) {
  if (mobileSelectField.value === 'country') {
    basicInfoForm.country = value
  } else if (mobileSelectField.value === 'state') {
    basicInfoForm.state = value
  } else if (mobileSelectField.value === 'birthMonth') {
    basicInfoForm.birthMonth = value
  } else if (mobileSelectField.value === 'birthDay') {
    basicInfoForm.birthDay = value
  } else if (mobileSelectField.value === 'birthYear') {
    basicInfoForm.birthYear = value
  }

  closeMobileSelect()
}

function goToRechargePage() {
  return navigateTo('/recharge')
}

function goToVipPage() {
  return navigateTo('/vip')
}

function openMobileLogoutConfirm() {
  showMobileLogoutConfirm.value = true
}

const logoutConfirmRef = ref<HTMLElement | null>(null)

function closeMobileLogoutConfirm() {
  if (isMobileLogoutPending.value) return
  showMobileLogoutConfirm.value = false
}

async function logoutFromMobileProfile() {
  if (isMobileLogoutPending.value) return

  try {
    isMobileLogoutPending.value = true
    await logout()
    toast('Logged out successfully.', 'success')
    await navigateTo('/')
  } catch (error) {
    toast(error instanceof Error ? `${error.message} You have been logged out on this device.` : 'You have been logged out on this device.', 'error')
    await navigateTo('/')
  } finally {
    isMobileLogoutPending.value = false
    showMobileLogoutConfirm.value = false
  }
}

watch([activeMobileSelect, showMobileLogoutConfirm], ([nextSelect, logoutConfirmVisible]) => {
  if (!import.meta.client) {
    return
  }

  setPageScrollLocked(Boolean(nextSelect) || logoutConfirmVisible)
})

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => showMobileLogoutConfirm.value,
  panel: logoutConfirmRef,
  onClose: closeMobileLogoutConfirm,
})

onMounted(() => {
  hasMounted.value = true
})

onBeforeUnmount(() => {
  if (!import.meta.client) {
    return
  }

  setPageScrollLocked(false)
})
</script>

<template>
  <div class="account-page">
    <h1 class="sr-only">Profile</h1>
    <section class="account-summary" aria-label="Account and VIP status">
      <div class="account-identity">
        <img :src="levelIconPath(profile.vipIconLevel)" :alt="profileVipTierName" class="account-identity__badge">
        <div class="account-identity__copy">
          <p><span>Username:</span><strong>{{ profile.username || '—' }}</strong></p>
          <p><span>Account ID:</span><strong>{{ profileAccountIdLabel }}</strong><button type="button" class="account-copy" aria-label="Copy account ID" @click="copyText(profile.accountId, 'Account ID')"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="3" width="12" height="14" rx="1"/><rect x="4" y="7" width="12" height="14" rx="1"/></svg></button></p>
        </div>
      </div>
      <div class="account-vip">
        <div class="account-vip__heading"><h2>{{ profileVipTierName }}</h2><button type="button" @click="goToVipPage">Upgrade</button><span>{{ profile.vipProgressLabel }}</span></div>
        <div class="account-vip__rail">
          <div class="account-vip__track" role="progressbar" aria-label="VIP progress" :aria-valuenow="Math.round(profile.vipProgressPercent)" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${profile.vipProgressPercent}%` }"></span></div>
          <img :src="levelIconPath(profile.vipIconLevel)" alt="" class="account-vip__current">
          <img :src="levelIconPath(Math.min(maxVipLevel, profile.vipIconLevel + 1))" alt="" class="account-vip__next">
        </div>
      </div>
    </section>
    <h2 class="account-section-title">Basic Info</h2>
        <section class="account-details">
          <div class="profile-card__inner">

            <div class="profile-info-groups">
              <section class="profile-info-group">
                <h3 class="profile-subsection-title">
                  <img src="/images/profile/icon-personal.svg" alt="" class="profile-heading-icon" />
                  <span>Personal Details</span>
                </h3>
                <div class="profile-field-grid profile-field-grid--basic profile-field-grid--two">
                  <label class="profile-desktop-field">
                    <span>First Name</span>
                    <input
                      v-model="basicInfoForm.firstName"
                      placeholder="First Name"
                      class="profile-field"
                      :class="{ 'profile-field--invalid': basicInfoErrors.firstName }"
                    />
                    <em v-if="basicInfoErrors.firstName" class="profile-field-error">{{ basicInfoErrors.firstName }}</em>
                  </label>
                  <label class="profile-desktop-field">
                    <span>Last Name</span>
                    <input
                      v-model="basicInfoForm.lastName"
                      placeholder="Last Name"
                      class="profile-field"
                      :class="{ 'profile-field--invalid': basicInfoErrors.lastName }"
                    />
                    <em v-if="basicInfoErrors.lastName" class="profile-field-error">{{ basicInfoErrors.lastName }}</em>
                  </label>
                </div>
              </section>

              <section class="profile-info-group">
                <h3 class="profile-subsection-title">
                  <img src="/images/profile/icon-contact.svg" alt="" class="profile-heading-icon" />
                  <span>Contact Info</span>
                </h3>
                <div class="profile-field-grid profile-field-grid--basic profile-field-grid--two">
                  <label class="profile-desktop-field">
                    <span>Email Address</span>
                    <input
                      v-model="emailForm.email"
                      placeholder="Email Address"
                      class="profile-field"
                      :class="{ 'profile-field--invalid': basicInfoErrors.email }"
                    />
                    <em v-if="basicInfoErrors.email" class="profile-field-error">{{ basicInfoErrors.email }}</em>
                  </label>
                  <label class="profile-desktop-field">
                    <span>Phone Number</span>
                    <input
                      v-model="phoneForm.phone"
                      placeholder="Phone Number"
                      class="profile-field"
                      :class="{ 'profile-field--invalid': basicInfoErrors.phone }"
                    />
                    <em v-if="basicInfoErrors.phone" class="profile-field-error">{{ basicInfoErrors.phone }}</em>
                  </label>
                </div>
              </section>

              <section class="profile-info-group">
                <h3 class="profile-subsection-title">
                  <img src="/images/profile/icon-address.svg" alt="" class="profile-heading-icon" />
                  <span>Address Info</span>
                </h3>
                <div class="profile-field-grid profile-field-grid--basic">
                  <label class="profile-desktop-field">
                    <span>Country</span>
                    <select
                      v-model="basicInfoForm.country"
                      class="profile-field profile-field--select"
                      :class="{ 'profile-field--invalid': basicInfoErrors.country, 'profile-field--placeholder': !basicInfoForm.country }"
                    >
                      <option value="" disabled>{{ countryPlaceholder }}</option>
                      <option v-for="option in countryOptions" :key="option.code" :value="option.code">{{ option.label }}</option>
                    </select>
                    <em v-if="basicInfoErrors.country" class="profile-field-error">{{ basicInfoErrors.country }}</em>
                  </label>
                  <label class="profile-desktop-field">
                    <span>State</span>
                    <select
                      v-model="basicInfoForm.state"
                      class="profile-field profile-field--select"
                      :class="{ 'profile-field--invalid': basicInfoErrors.state, 'profile-field--placeholder': !basicInfoForm.state }"
                    >
                      <option value="" disabled>{{ statePlaceholder }}</option>
                      <option v-for="option in stateOptions" :key="option.code" :value="option.code">{{ option.label }}</option>
                    </select>
                    <em v-if="basicInfoErrors.state" class="profile-field-error">{{ basicInfoErrors.state }}</em>
                  </label>
                  <label class="profile-desktop-field profile-field-wrap">
                    <span>City</span>
                    <input
                      v-model="basicInfoForm.city"
                      placeholder="City"
                      class="profile-field"
                      :class="{ 'profile-field--invalid': basicInfoErrors.city }"
                    />
                    <em v-if="basicInfoErrors.city" class="profile-field-error">{{ basicInfoErrors.city }}</em>
                  </label>
                  <label class="profile-desktop-field profile-desktop-field--address profile-field-wrap">
                    <span>Address</span>
                    <input
                      v-model="basicInfoForm.address"
                      placeholder="Address"
                      class="profile-field"
                      :class="{ 'profile-field--invalid': basicInfoErrors.address }"
                    />
                    <em v-if="basicInfoErrors.address" class="profile-field-error">{{ basicInfoErrors.address }}</em>
                  </label>
                  <label class="profile-desktop-field profile-field-wrap">
                    <span>Zip Code</span>
                    <input
                      v-model="basicInfoForm.zipCode"
                      placeholder="Zip Code"
                      class="profile-field"
                      :class="{ 'profile-field--invalid': basicInfoErrors.zipCode }"
                    />
                    <em v-if="basicInfoErrors.zipCode" class="profile-field-error">{{ basicInfoErrors.zipCode }}</em>
                  </label>
                </div>
              </section>

              <section class="profile-info-group profile-info-group--dob">
                <h3 class="profile-subsection-title">
                  <img src="/images/profile/icon-date.svg" alt="" class="profile-heading-icon" />
                  <span>Date Of Birth</span>
                </h3>
                <div class="profile-field-grid profile-field-grid--dob">
                  <label class="profile-desktop-field">
                    <span>Month</span>
                    <select
                      v-model="basicInfoForm.birthMonth"
                      class="profile-field profile-field--select"
                      :class="{ 'profile-field--invalid': basicInfoErrors.birthMonth, 'profile-field--placeholder': isPlaceholder(basicInfoForm.birthMonth, firstMonthOption) }"
                    >
                      <option v-for="option in monthOptions" :key="option" :value="option">{{ option }}</option>
                    </select>
                    <em v-if="basicInfoErrors.birthMonth" class="profile-field-error">{{ basicInfoErrors.birthMonth }}</em>
                  </label>
                  <label class="profile-desktop-field">
                    <span>Day</span>
                    <select
                      v-model="basicInfoForm.birthDay"
                      class="profile-field profile-field--select"
                      :class="{ 'profile-field--invalid': basicInfoErrors.birthDay, 'profile-field--placeholder': isPlaceholder(basicInfoForm.birthDay, firstDayOption) }"
                    >
                      <option v-for="option in dayOptions" :key="option" :value="option">{{ option }}</option>
                    </select>
                    <em v-if="basicInfoErrors.birthDay" class="profile-field-error">{{ basicInfoErrors.birthDay }}</em>
                  </label>
                  <label class="profile-desktop-field">
                    <span>Year</span>
                    <select
                      v-model="basicInfoForm.birthYear"
                      class="profile-field profile-field--select"
                      :class="{ 'profile-field--invalid': basicInfoErrors.birthYear, 'profile-field--placeholder': isPlaceholder(basicInfoForm.birthYear, firstYearOption) }"
                    >
                      <option v-for="option in yearOptions" :key="option" :value="option">{{ option }}</option>
                    </select>
                    <em v-if="basicInfoErrors.birthYear" class="profile-field-error">{{ basicInfoErrors.birthYear }}</em>
                  </label>
                </div>

                <div class="profile-desktop-actions">
                  <p class="profile-address-note">
                    Use accurate info for a smoother redemption.
                  </p>
                  <button type="button" class="profile-primary-btn" :disabled="updatePayoutProfilePending" @click="submitBasicInfo">
                    {{ updatePayoutProfilePending ? 'Saving...' : 'Confirm' }}
                  </button>
                </div>
              </section>

              <section v-if="showDesktopStandalonePassword" class="profile-info-group profile-info-group--password">
                <div class="profile-section-head">
                  <h3 class="profile-subsection-title">
                    <img src="/images/profile/icon-password.svg" alt="" class="profile-heading-icon" />
                    <span>{{ profileSectionConfig.password.title }}</span>
                  </h3>
                  <span v-if="profileSectionConfig.password.desktopStatus" class="profile-section-status">{{ profileSectionConfig.password.desktopStatus }}</span>
                </div>

                <p v-if="isPasswordSetupMode" class="profile-section-hint">
                  {{ passwordSetupUnavailableMessage }}
                </p>

                <template v-else>
                  <div class="profile-field-stack">
                    <div class="profile-field-wrap">
                      <input
                        v-model="passwordForm.currentPassword"
                        type="password"
                        placeholder="Current Password"
                        class="profile-field"
                        :class="{ 'profile-field--invalid': passwordErrors.currentPassword }"
                      />
                      <em v-if="passwordErrors.currentPassword" class="profile-field-error">{{ passwordErrors.currentPassword }}</em>
                    </div>
                    <div class="profile-field-wrap">
                      <input
                        v-model="passwordForm.newPassword"
                        type="password"
                        placeholder="New Password"
                        class="profile-field"
                        :class="{ 'profile-field--invalid': passwordErrors.newPassword }"
                      />
                      <em v-if="passwordErrors.newPassword" class="profile-field-error">{{ passwordErrors.newPassword }}</em>
                    </div>
                    <div class="profile-field-wrap">
                      <input
                        v-model="passwordForm.confirmPassword"
                        type="password"
                        placeholder="Confirm Password"
                        class="profile-field"
                        :class="{ 'profile-field--invalid': passwordErrors.confirmPassword }"
                      />
                      <em v-if="passwordErrors.confirmPassword" class="profile-field-error">{{ passwordErrors.confirmPassword }}</em>
                    </div>
                  </div>

                  <button type="button" class="profile-primary-btn profile-section-action" :disabled="changePasswordPending" @click="submitPassword">
                    {{ changePasswordPending ? 'Changing...' : 'Change Password' }}
                  </button>
                </template>
              </section>
            </div>
          </div>
        </section>


        <section v-if="showDesktopSocialConnect" class="account-social">
          <div class="profile-split profile-split--single">
            <div class="profile-split__col">
              <h2 class="profile-section-title">{{ profileSectionConfig['social-connect'].title }}</h2>

              <div class="profile-social-stack">
                <div
                  v-for="social in visibleSocialConnections"
                  :key="social.id"
                  class="profile-social-row"
                >
                  <div class="profile-social-brand">
                    <span class="profile-social-badge" :class="`profile-social-badge--${social.id}`">
                      <img :src="socialIconPath(social.id)" :alt="social.label" class="profile-social-badge__icon" />
                    </span>
                    <span class="profile-social-label">{{ social.label }}</span>
                  </div>

                  <span v-if="!isDraft && !social.connected" class="profile-social-status">Not Connected</span>
                  <span v-else-if="social.connected" class="profile-social-status">Connected</span>
                </div>
              </div>
            </div>
          </div>
        </section>

    <div class="account-utilities">
      <button class="account-utility account-utility--support" type="button" :disabled="isMobileSupportPending" :aria-busy="isMobileSupportPending" @click="openMobileSupportChat">
        <img src="/images/header/support.webp" alt="">
        <span>{{ isMobileSupportPending ? 'Opening…' : 'Support' }}</span>
      </button>
      <button v-if="MAIL_ENABLED" class="account-utility account-utility--mail" type="button" @click="openMailBox">
        <img src="/images/header/account/email-active.svg" alt="">
        <span>Mail</span>
        <b v-if="mailNotificationCount" class="account-utility__badge">{{ mailNotificationLabel }}</b>
      </button>
      <button class="account-utility account-utility--logout" type="button" @click="showMobileLogoutConfirm = true">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5v16h5m4-12 4 4-4 4m-5-4h12" /></svg>
        <span>Log out</span>
      </button>
    </div>
    <Teleport to="body">
      <Transition name="app-modal" appear>
        <div
          v-if="showMobileLogoutConfirm"
          class="profile-mobile-logout-confirm"
          @click.self="closeMobileLogoutConfirm"
        >
          <div ref="logoutConfirmRef" class="profile-mobile-logout-confirm__panel app-modal-motion" role="dialog" aria-modal="true" aria-labelledby="profile-mobile-logout-title">
            <button
              type="button"
              class="profile-mobile-logout-confirm__close"
              aria-label="Close logout confirmation"
              :disabled="isMobileLogoutPending"
              @click="closeMobileLogoutConfirm"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.8" d="M7 7l10 10M17 7 7 17" />
              </svg>
            </button>
            <div class="profile-mobile-logout-confirm__icon">
              <img src="/icons/icon-exit.svg" alt="" />
            </div>
            <p class="profile-mobile-logout-confirm__eyebrow">Account session</p>
            <h2 id="profile-mobile-logout-title" class="profile-mobile-logout-confirm__title">{{ brand.copy.auth.logoutTitle }}</h2>
            <p class="profile-mobile-logout-confirm__desc">Your current session will be closed on this device.</p>
            <div class="profile-mobile-logout-confirm__actions">
              <button
                type="button"
                class="profile-mobile-logout-confirm__btn profile-mobile-logout-confirm__btn--ghost"
                :disabled="isMobileLogoutPending"
                @click="closeMobileLogoutConfirm"
              >
                Cancel
              </button>
              <button
                type="button"
                class="profile-mobile-logout-confirm__btn profile-mobile-logout-confirm__btn--primary"
                :disabled="isMobileLogoutPending"
                @click="logoutFromMobileProfile"
              >
                {{ isMobileLogoutPending ? 'Logging out...' : 'Log out' }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
<style scoped>
.account-page { width: 82%; min-width: min(100%, 960px); max-width: 1180px; margin: 0 auto; padding: 24px 28px 64px; color: #fff; font-family: var(--font-body); }
.account-summary, .account-details, .account-social { border: 1px solid transparent; border-image: url('/images/common/panel-purple.webp') 24 fill / 16px / 0 stretch; border-radius: 14px; }
.account-summary { display: grid; grid-template-columns: 1fr 1fr; min-height: 156px; }
.account-identity { display: flex; align-items: center; gap: 8px; padding: 12px 16px 12px 6px; min-width: 0; }
.account-identity__badge { width: 134px; height: 134px; flex-shrink: 0; object-fit: contain; }
.account-identity__copy { min-width: 0; }
.account-identity__copy p { display: flex; align-items: center; gap: 8px; margin: 8px 0; font-size: clamp(16px, 1.6vw, 22px); }
.account-identity__copy p > span { color: #8298ce; white-space: nowrap; }
.account-identity__copy strong { font-weight: 400; min-width: 0; overflow-wrap: anywhere; }
.account-copy { width: 26px; height: 28px; flex-shrink: 0; display: grid; place-items: center; color: #d267ef; }
.account-copy svg { width: 21px; height: 21px; stroke: currentColor; fill: none; stroke-width: 1.8; filter: drop-shadow(0 0 3px #d06eee66); }
.account-vip { align-self: center; padding: 18px 22px; border-left: 1px solid #5e56864d; }
.account-vip__heading { display: flex; align-items: center; gap: 10px; }
.account-vip__heading h2 { margin: 0; font: 400 27px/1 var(--font-display-condensed); }
.account-vip__heading button { padding: 5px 9px; border: 1px solid #a067cc; border-radius: 18px; background: #332072; box-shadow: inset 0 0 5px #b56cde55; color: #fff; font-size: 12px; }
.account-vip__heading > span { margin-left: auto; color: #8298ce; font-size: 14px; }
.account-vip__rail { position: relative; height: 56px; margin-top: 8px; }
.account-vip__rail img { position: absolute; top: 0; width: 56px; height: 56px; object-fit: contain; }
.account-vip__current { left: -10px; }
.account-vip__next { right: -10px; }
.account-vip__track { position: absolute; left: 20px; right: 20px; top: 23px; height: 11px; border-radius: 20px; overflow: hidden; background: #100c35; }
.account-vip__track span { display: block; height: 100%; border-radius: inherit; background: #6559ec; }
.account-section-title { font-size: 23px; font-weight: 400; margin: 16px 7px 6px; }
.account-details { padding: 20px 22px 28px; }
.profile-info-groups { display: grid; grid-template-columns: 1fr 1fr; gap: 20px 52px; }
.profile-info-group { min-width: 0; }
.profile-subsection-title { display: flex; align-items: center; gap: 10px; margin: 0 0 16px; color: #fff; font-size: 20px; font-weight: 400; }
.profile-heading-icon { width: 21px; height: 21px; object-fit: contain; filter: brightness(0) invert(1); }
.profile-field-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 8px; }
.profile-field-grid--two { grid-template-columns: 1fr; gap: 18px; }
.profile-desktop-field { display: block; min-width: 0; }
.profile-desktop-field > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.account-page :deep(.profile-field) { width: 100%; min-width: 0; height: 44px; padding: 0 12px; border: 1px solid transparent !important; border-radius: 12px !important; background: #0d0c2b !important; color: #e2d9ef !important; font: 400 13px var(--font-body); outline: none; box-shadow: none !important; }
.account-page :deep(.profile-field:focus) { border-color: #b380df !important; box-shadow: 0 0 0 2px #b380df22 !important; }
.account-page :deep(.profile-field--invalid) { border-color: #e58ca9 !important; }
.profile-field::placeholder { color: #929ac1; opacity: 1; }
.account-page :deep(select.profile-field--placeholder) { color: #929ac1 !important; }
select.profile-field { appearance: auto; color-scheme: dark; padding-right: 4px; }
.profile-desktop-field--address { grid-column: span 2; }
.profile-field-error { display: block; margin-top: 5px; color: #f3a6bd; font-size: 11px; font-style: normal; }
.profile-desktop-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 30px; }
.profile-address-note { margin: 0; color: #5ce79e; font-size: 12px; line-height: 1.4; }
.profile-address-note::before { content: '!'; display: inline-grid; place-items: center; width: 12px; height: 12px; border-radius: 50%; color: #122641; background: #5ce79e; font-size: 10px; font-weight: 700; margin-right: 3px; }
.account-page .profile-primary-btn { flex-shrink: 0; padding: 7px 12px; min-height: 32px; border: 1px solid #d987ee !important; border-radius: 6px !important; background: #9324df !important; box-shadow: inset 0 3px 6px #ef9cffaa, 0 0 8px #b145df55 !important; color: #fff; font: 400 15px var(--font-display-condensed); }
.account-page .profile-primary-btn:disabled { opacity: .5; cursor: wait; }
.profile-info-group--password { grid-column: 1 / -1; }
.profile-field-stack { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.profile-section-head { display: flex; align-items: baseline; justify-content: space-between; }
.profile-section-status, .profile-section-hint { color: #a798be; font-size: 12px; }
.account-page .profile-section-action { display: block; margin: 30px 0 0 auto; min-height: 38px; }
.account-social { padding: 18px 22px; margin-top: 18px; }
.profile-section-title { margin: 0 0 14px; font-size: 19px; font-weight: 400; }
.profile-social-row, .profile-social-brand { display: flex; align-items: center; gap: 8px; }
.profile-social-row { justify-content: space-between; padding: 8px 0; }
.profile-social-badge__icon { width: 24px; height: 24px; }
.profile-social-status { color: #b9a6d0; font-size: 12px; }
.account-utilities { display: flex; gap: 20px; justify-content: flex-end; margin-top: 18px; color: #b9a6d0; font-size: 13px; }
@media (min-width: 1001px) {
 .account-utilities { display: none; }
}
.account-utility svg { display: none; }
.account-page :is(button,a):focus-visible { outline: 2px solid #d2a4ff; outline-offset: 3px; }
.profile-mobile-logout-confirm { position: fixed; inset: 0; z-index: 160; display: grid; place-items: center; padding: 16px; background: #020411bd; }
.profile-mobile-logout-confirm__panel { position: relative; max-width: 380px; padding: 28px 22px 22px; }
.profile-mobile-logout-confirm__close { position: absolute; top: 8px; right: 8px; width: 28px; height: 28px; padding: 6px; }
.profile-mobile-logout-confirm__icon { display: none; }
.profile-mobile-logout-confirm__eyebrow { color: #a898c2; font-size: 12px; }
.profile-mobile-logout-confirm__title { margin: 12px 0; font-size: 22px; }
.profile-mobile-logout-confirm__desc { color: #b6a8c9; font-size: 13px; }
.profile-mobile-logout-confirm__actions { display: flex; gap: 12px; margin-top: 22px; }
.profile-mobile-logout-confirm__btn { flex: 1; padding: 10px; }
@media (max-width:1000px) {
 .account-page { width: 100%; min-width: 0; max-width: 580px; padding: 16px 0 0; }
 .account-utilities { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
 .account-utility--logout { grid-column: 1 / -1; }
 .account-utility { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; padding: 10px 12px; border: 1px solid #343460; border-radius: 10px; background: #12132f; color: #d5d3ed; font: 600 14px/1.2 var(--font-body); transition: background-color 160ms ease, border-color 160ms ease, transform 160ms ease; }
 .account-utility--support { border-color: #51427a; background: #1a183b; color: #eee6fa; }
 .account-utility svg { display: block; width: 21px; height: 20px; flex: 0 0 21px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
 .account-utility img { display: block; width: 22px; height: 20px; flex: 0 0 22px; object-fit: contain; }
 .account-utility__badge { min-width: 18px; padding: 2px 5px; border-radius: 999px; background: #d45be9; color: #fff; font-size: 10px; line-height: 1.1; }
 .account-utility--mail { border-color: #3d507e; background: #171d3b; color: #e1e8fa; }
 .account-utility--logout { border-color: #383552; background: #12132c; color: #aaa5c0; }
 @media (hover: hover) {
   .account-utility:not(:disabled):hover { border-color: #8070ae; background: #211e46; transform: translateY(-1px); }
 }
 .account-utility:active:not(:disabled) { background: #43275f; border-color: #c293ef; transform: translateY(0); }
 .account-utility:disabled { opacity: .5; cursor: wait; }
 .account-summary { grid-template-columns: 1fr; }
 .account-identity { padding: 10px 8px; gap: 0; min-height: 136px; }
 .account-identity__badge { width: 36%; height: 128px; }
 .account-identity__copy p { font-size: clamp(14px, 4.2vw, 21px); gap: 6px; }
 .account-vip { margin: 0 12px; padding: 12px 4px; border-left: 0; border-top: 1px solid #5e56864d; }
 .account-vip__heading h2 { font-size: 26px; }
 .account-vip__heading > span { font-size: 14px; }
 .account-section-title { font-size: 20px; margin-top: 12px; }
 .account-details { padding: 14px 12px 24px; }
 .profile-info-groups { grid-template-columns: 1fr; gap: 18px; }
 .profile-subsection-title { font-size: 18px; margin-bottom: 12px; gap: 8px; }
 .profile-heading-icon { width: 20px; height: 20px; }
 .profile-field-grid { gap: 12px 8px; }
 .profile-field-grid--two { gap: 14px; }
 .account-page :deep(.profile-field) { height: 42px; font-size: 16px; padding-inline: 10px; border-radius: 18px !important; }
 .account-page select.profile-field { font-size: 12px; padding-inline: 6px; }
 .profile-desktop-actions { flex-wrap: wrap; justify-content: flex-end; margin-top: 18px; }
 .profile-address-note { flex-basis: 100%; font-size: 12px; }
 .account-page .profile-primary-btn { font-size: 20px; min-height: 36px; }
 .profile-field-stack { grid-template-columns: 1fr; gap: 14px; }
 .account-page .profile-section-action { margin-top: 20px; }
}
</style>
