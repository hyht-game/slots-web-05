<script setup lang="ts">
import type { UpdatePayoutProfileBody } from '~/api/usePlayerProfile'
import type { User } from '~/mock/user'
import {
  containsChineseText,
  isValidUsZipCode,
  normalizeCountryCode,
  normalizeStateCode,
  PROFILE_COUNTRY_OPTIONS,
  PROFILE_STATE_OPTIONS,
} from '~/lib/profile-location'

const props = defineProps<{
  loading?: boolean
  modelValue: boolean
  user?: User | null
}>()

const emit = defineEmits<{
  close: []
  submit: [body: UpdatePayoutProfileBody]
  'update:modelValue': [value: boolean]
}>()

const { setPageScrollLocked } = usePageScrollLock()
const panelRef = ref<HTMLElement | null>(null)

const countryPlaceholder = 'Select Country'
const statePlaceholder = 'Select State'
const monthPlaceholder = 'Month'
const dayPlaceholder = 'Day'
const yearPlaceholder = 'Year'
const countryOptions = PROFILE_COUNTRY_OPTIONS
const stateOptions = PROFILE_STATE_OPTIONS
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
const maxBirthYear = new Date().getFullYear()
const minBirthYear = 1900
const yearOptions = [
  yearPlaceholder,
  ...Array.from({ length: Math.max(0, maxBirthYear - minBirthYear + 1) }, (_, index) => String(maxBirthYear - index)),
]

const form = reactive({
  address: '',
  birthDay: dayPlaceholder,
  birthMonth: monthPlaceholder,
  birthYear: yearPlaceholder,
  city: '',
  country: '',
  email: '',
  firstName: '',
  lastName: '',
  phone: '',
  state: '',
  zipCode: '',
})

const isBusy = computed(() => Boolean(props.loading))
const zipCodeError = computed(() => {
  if (!form.zipCode.trim()) return 'Enter your ZIP code.'
  if (!isValidUsZipCode(form.zipCode)) return 'Enter a valid U.S. ZIP code.'
  return ''
})
const cityError = computed(() => {
  if (!form.city.trim()) return 'Enter your city.'
  if (containsChineseText(form.city)) return 'City cannot contain Chinese characters.'
  return ''
})
const addressError = computed(() => {
  if (!form.address.trim()) return 'Enter your address.'
  if (containsChineseText(form.address)) return 'Address cannot contain Chinese characters.'
  return ''
})
const isFormReady = computed(() => (
  !addressError.value
  && !isPlaceholder(form.birthDay, dayPlaceholder)
  && !isPlaceholder(form.birthMonth, monthPlaceholder)
  && !isPlaceholder(form.birthYear, yearPlaceholder)
  && !cityError.value
  && Boolean(form.country.trim())
  && Boolean(form.email.trim())
  && Boolean(form.firstName.trim())
  && Boolean(form.lastName.trim())
  && Boolean(form.phone.trim())
  && Boolean(form.state.trim())
  && !zipCodeError.value
))

watch(() => props.modelValue, open => {
  setPageScrollLocked(open)
  if (open) syncFormFromUser()
}, { immediate: true })

onBeforeUnmount(() => {
  setPageScrollLocked(false)
})

function syncFormFromUser() {
  const user = props.user
  form.address = user?.address || ''
  form.birthDay = normalizeSelectValue(user?.birthDay, dayOptions, dayPlaceholder)
  form.birthMonth = normalizeSelectValue(user?.birthMonth, monthOptions, monthPlaceholder)
  form.birthYear = normalizeSelectValue(user?.birthYear, yearOptions, yearPlaceholder)
  form.city = user?.city || ''
  form.country = normalizeCountryCode(user?.country)
  form.email = user?.email || ''
  form.firstName = user?.firstName || ''
  form.lastName = user?.lastName || ''
  form.phone = user?.phone || ''
  form.state = normalizeStateCode(user?.state)
  form.zipCode = user?.zipCode || ''
}

function normalizeSelectValue(value: string | undefined, options: string[], fallback: string) {
  const normalizedValue = value?.trim()
  if (!normalizedValue) return fallback

  const matchedOption = options.find(option => option.toLowerCase() === normalizedValue.toLowerCase())
  return matchedOption || fallback
}

function isPlaceholder(value: string, fallback: string) {
  return !value.trim() || value === fallback
}

function createDateOfBirthValue() {
  const monthIndex = monthOptions.indexOf(form.birthMonth)
  if (monthIndex <= 0) return ''

  return `${form.birthYear}-${String(monthIndex).padStart(2, '0')}-${form.birthDay}`
}

function close() {
  if (isBusy.value) return
  emit('update:modelValue', false)
  emit('close')
}

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.modelValue,
  panel: panelRef,
  onClose: close,
})

function submit() {
  if (isBusy.value || !isFormReady.value) return

  emit('submit', {
    address: form.address.trim(),
    city: form.city.trim(),
    country: form.country.trim(),
    date_of_birth: createDateOfBirthValue(),
    email: form.email.trim(),
    first_name: form.firstName.trim(),
    last_name: form.lastName.trim(),
    phone: form.phone.trim(),
    state: form.state.trim(),
    zip_code: form.zipCode.trim(),
  })
}
</script>

<template>
  <Teleport to="body">
    <Transition name="payout-profile-modal">
      <div v-if="modelValue" class="payout-profile-backdrop" @click.self="close">
        <section ref="panelRef" class="payout-profile-modal" role="dialog" aria-modal="true" aria-label="Save payout profile">
          <button type="button" class="payout-profile-modal__close" :disabled="isBusy" aria-label="Close" @click="close">
            ×
          </button>

          <div class="payout-profile-modal__head">
            <span>Required To Cash Out</span>
            <h2>Complete Your Payout Profile</h2>
            <p>We need this information before we can process your redemption.</p>
          </div>

          <form class="payout-profile-modal__form" @submit.prevent="submit">
            <div class="payout-profile-modal__grid">
              <label>
                <span>First Name</span>
                <input v-model="form.firstName" :disabled="isBusy" autocomplete="given-name" placeholder="First Name" />
              </label>
              <label>
                <span>Last Name</span>
                <input v-model="form.lastName" :disabled="isBusy" autocomplete="family-name" placeholder="Last Name" />
              </label>
            </div>

            <div class="payout-profile-modal__grid">
              <label>
                <span>Country</span>
                <select v-model="form.country" :disabled="isBusy" autocomplete="country-name" :class="{ 'payout-profile-modal__field--placeholder': !form.country }">
                  <option value="" disabled>{{ countryPlaceholder }}</option>
                  <option v-for="option in countryOptions" :key="option.code" :value="option.code">{{ option.label }}</option>
                </select>
              </label>
              <label>
                <span>State</span>
                <select v-model="form.state" :disabled="isBusy" autocomplete="address-level1" :class="{ 'payout-profile-modal__field--placeholder': !form.state }">
                  <option value="" disabled>{{ statePlaceholder }}</option>
                  <option v-for="option in stateOptions" :key="option.code" :value="option.code">{{ option.label }}</option>
                </select>
              </label>
            </div>

            <div class="payout-profile-modal__grid">
              <label>
                <span>City</span>
                <input v-model="form.city" :disabled="isBusy" autocomplete="address-level2" placeholder="City" />
                <em v-if="cityError && form.city.trim()" class="payout-profile-modal__error payout-profile-modal__error--flow">{{ cityError }}</em>
              </label>
              <label class="payout-profile-modal__field-wrap">
                <span>ZIP Code</span>
                <input v-model="form.zipCode" :disabled="isBusy" autocomplete="postal-code" placeholder="Zip Code" />
                <em v-if="zipCodeError && form.zipCode.trim()" class="payout-profile-modal__error">{{ zipCodeError }}</em>
              </label>
            </div>

            <label>
              <span>Address</span>
              <textarea v-model="form.address" :disabled="isBusy" autocomplete="street-address" placeholder="Address"></textarea>
              <em v-if="addressError && form.address.trim()" class="payout-profile-modal__error payout-profile-modal__error--flow">{{ addressError }}</em>
            </label>

            <div>
              <h3 class="payout-profile-modal__subhead">Date Of Birth</h3>
              <div class="payout-profile-modal__grid payout-profile-modal__grid--dob">
                <label>
                  <span>Month</span>
                  <select v-model="form.birthMonth" :disabled="isBusy" :class="{ 'payout-profile-modal__field--placeholder': isPlaceholder(form.birthMonth, monthPlaceholder) }">
                    <option v-for="option in monthOptions" :key="option" :value="option">{{ option }}</option>
                  </select>
                </label>
                <label>
                  <span>Day</span>
                  <select v-model="form.birthDay" :disabled="isBusy" :class="{ 'payout-profile-modal__field--placeholder': isPlaceholder(form.birthDay, dayPlaceholder) }">
                    <option v-for="option in dayOptions" :key="option" :value="option">{{ option }}</option>
                  </select>
                </label>
                <label>
                  <span>Year</span>
                  <select v-model="form.birthYear" :disabled="isBusy" :class="{ 'payout-profile-modal__field--placeholder': isPlaceholder(form.birthYear, yearPlaceholder) }">
                    <option v-for="option in yearOptions" :key="option" :value="option">{{ option }}</option>
                  </select>
                </label>
              </div>
            </div>

            <div class="payout-profile-modal__grid">
              <label>
                <span>Email</span>
                <input v-model="form.email" type="email" :disabled="isBusy" autocomplete="email" placeholder="Email Address" />
              </label>
              <label>
                <span>Phone</span>
                <input v-model="form.phone" :disabled="isBusy" autocomplete="tel" placeholder="Phone Number" />
              </label>
            </div>

            <p class="payout-profile-modal__address-note">
              Use accurate info for a smoother redemption.
            </p>

            <button type="submit" class="payout-profile-modal__submit" :disabled="isBusy || !isFormReady">
              {{ isBusy ? 'Saving...' : 'Save & Continue' }}
            </button>
          </form>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.payout-profile-backdrop {
  position: fixed;
  inset: 0;
  z-index: 170;
  display: grid;
  place-items: center;
  overflow-y: auto;
  background:
    radial-gradient(circle at 50% 24%, rgba(179, 72, 255, 0.2), transparent 34%),
    rgba(0, 0, 0, 0.74);
  padding: 18px;
}

.payout-profile-modal {
  position: relative;
  display: flex;
  width: min(620px, 100%);
  max-height: min(820px, calc(100dvh - 28px));
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 28px;
  background:
    radial-gradient(circle at 50% 0%, rgba(164, 31, 253, 0.2), transparent 38%),
    linear-gradient(180deg, #262934 0%, #171a22 100%);
  padding: 26px;
  color: #fff;
  box-shadow: 0 30px 96px rgba(0, 0, 0, 0.48);
}

.payout-profile-modal__close {
  position: absolute;
  right: 16px;
  top: 14px;
  display: grid;
  height: 34px;
  width: 34px;
  place-items: center;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.78);
  font-size: 24px;
  line-height: 1;
}

.payout-profile-modal__close:disabled {
  cursor: progress;
  background: rgba(255, 255, 255, 0.035);
  opacity: 1;
}

.payout-profile-modal__head span {
  color: #54ff91;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.payout-profile-modal__head h2 {
  margin-top: 10px;
  font-family: var(--font-heading);
  max-width: calc(100% - 42px);
  font-size: clamp(1.75rem, 4.8vw, 2.25rem);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: 0;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.payout-profile-modal__head p {
  margin-top: 10px;
  max-width: 440px;
  color: rgba(255, 255, 255, 0.52);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.45;
}

.payout-profile-modal__form {
  display: grid;
  gap: 14px;
  margin-top: 22px;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 4px;
  scrollbar-color: rgba(217, 184, 255, 0.58) rgba(255, 255, 255, 0.06);
  scrollbar-width: thin;
}

.payout-profile-modal__form::-webkit-scrollbar {
  width: 6px;
}

.payout-profile-modal__form::-webkit-scrollbar-track {
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
}

.payout-profile-modal__form::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(217, 184, 255, 0.92), rgba(179, 72, 255, 0.72));
}

.payout-profile-modal__grid {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.payout-profile-modal__grid--dob {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.payout-profile-modal__form label {
  display: grid;
  gap: 7px;
}

.payout-profile-modal__field-wrap {
  position: relative;
}

.payout-profile-modal__form label span,
.payout-profile-modal__subhead {
  color: rgba(255, 255, 255, 0.54);
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.payout-profile-modal__subhead {
  margin-bottom: 8px;
}

.payout-profile-modal__form input,
.payout-profile-modal__form select,
.payout-profile-modal__form textarea {
  height: 44px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.06);
  padding: 0 13px;
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  outline: none;
}

.payout-profile-modal__form textarea {
  min-height: 82px;
  resize: vertical;
  padding-top: 12px;
  line-height: 1.35;
}

.payout-profile-modal__form select {
  appearance: none;
  background:
    linear-gradient(45deg, transparent 50%, rgba(255, 255, 255, 0.62) 50%) right 17px center / 6px 6px no-repeat,
    linear-gradient(135deg, rgba(255, 255, 255, 0.62) 50%, transparent 50%) right 12px center / 6px 6px no-repeat,
    rgba(255, 255, 255, 0.06);
  padding-right: 32px;
}

.payout-profile-modal__field--placeholder {
  color: rgba(255, 255, 255, 0.42);
}

.payout-profile-modal__form input::placeholder,
.payout-profile-modal__form textarea::placeholder {
  color: rgba(255, 255, 255, 0.42);
}

.payout-profile-modal__error {
  position: absolute;
  left: 0;
  top: calc(100% + 4px);
  z-index: 2;
  color: #ff7a7d;
  font-size: 11px;
  font-style: normal;
  font-weight: 800;
}

.payout-profile-modal__error--flow {
  position: static;
  display: block;
  margin-top: -2px;
}

.payout-profile-modal__form input:focus,
.payout-profile-modal__form select:focus,
.payout-profile-modal__form textarea:focus {
  border-color: rgba(179, 72, 255, 0.72);
  box-shadow: 0 0 0 2px rgba(179, 72, 255, 0.16);
}

.payout-profile-modal__submit {
  position: sticky;
  bottom: 0;
  z-index: 2;
  margin-top: 4px;
  height: 48px;
  flex-shrink: 0;
  border-radius: 16px;
  background: linear-gradient(180deg, #b330ff 0%, #6200f1 100%);
  color: #fff;
  font-size: 15px;
  font-weight: 900;
  box-shadow: 0 16px 28px rgba(98, 0, 241, 0.24);
  transition: transform 120ms ease, filter 120ms ease;
}

.payout-profile-modal__address-note {
  margin: 0;
  position: relative;
  border: 1px solid rgba(255, 214, 92, 0.18);
  border-radius: 13px;
  background:
    radial-gradient(circle at 0% 50%, rgba(255, 214, 92, 0.16), transparent 44%),
    rgba(255, 255, 255, 0.045);
  padding: 11px 13px 11px 30px;
  color: rgba(255, 245, 204, 0.88);
  font-size: 12px;
  font-weight: 850;
  line-height: 1.35;
  white-space: normal;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.055), 0 10px 22px rgba(0, 0, 0, 0.12);
}

.payout-profile-modal__address-note::before {
  position: absolute;
  left: 13px;
  top: 50%;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #FFD65C;
  box-shadow: 0 0 12px rgba(255, 214, 92, 0.58);
  content: "";
  transform: translateY(-50%);
}

.payout-profile-modal__submit::before {
  content: '';
  position: absolute;
  inset: -14px -2px auto;
  z-index: -1;
  height: 14px;
  pointer-events: none;
  background: linear-gradient(180deg, transparent, #171a22);
}

.payout-profile-modal__submit:disabled {
  cursor: not-allowed;
  filter: none;
  opacity: 1;
}

.payout-profile-modal__submit:active:not(:disabled) {
  transform: translateY(2px) scale(0.982);
  filter: brightness(0.96);
}

.payout-profile-modal-enter-active,
.payout-profile-modal-leave-active {
  transition: opacity 0.26s ease;
}

.payout-profile-modal-enter-active .payout-profile-modal,
.payout-profile-modal-leave-active .payout-profile-modal {
  transition: transform 0.38s cubic-bezier(0.18, 0.9, 0.24, 1), opacity 0.26s ease;
}

.payout-profile-modal-enter-from,
.payout-profile-modal-leave-to {
  opacity: 0;
}

.payout-profile-modal-enter-from .payout-profile-modal,
.payout-profile-modal-leave-to .payout-profile-modal {
  opacity: 0;
  transform: translateY(18px) scale(0.96);
}

@media (max-width: 1000px) {
  .payout-profile-backdrop {
    align-items: end;
    padding: 12px;
  }

  .payout-profile-modal {
    max-height: calc(100dvh - 22px);
    border-radius: 24px;
    padding: 22px 16px calc(18px + env(safe-area-inset-bottom));
  }

  .payout-profile-modal__head h2 {
    font-size: clamp(1.45rem, 6.7vw, 1.86rem);
  }

  .payout-profile-modal__form {
    margin-top: 16px;
    padding-right: 2px;
  }

  .payout-profile-modal__grid {
    grid-template-columns: 1fr;
  }

  .payout-profile-modal__grid--dob {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .payout-profile-modal__address-note {
    white-space: normal;
  }
}

/* Nova visual system */
.payout-profile-backdrop {
  background: rgba(3, 8, 24, 0.78);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.payout-profile-modal {
  border: 1px solid transparent;
  border-radius: 16px;
  background:
    linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.72), rgba(125, 61, 255, 0.58), rgba(255, 43, 214, 0.68)) border-box;
  box-shadow: 0 24px 64px rgba(1, 6, 22, 0.52), 0 0 28px rgba(125, 61, 255, 0.14);
}

.payout-profile-modal__head span,
.payout-profile-modal__form label span,
.payout-profile-modal__subhead {
  color: var(--nova-accent-secondary);
}

.payout-profile-modal__form {
  scrollbar-color: rgba(126, 250, 255, 0.58) rgba(17, 28, 61, 0.72);
}

.payout-profile-modal__form::-webkit-scrollbar-thumb {
  background: var(--nova-gradient-primary);
}

.payout-profile-modal__form input,
.payout-profile-modal__form select,
.payout-profile-modal__form textarea {
  border-color: rgba(126, 250, 255, 0.14);
  border-radius: 10px;
  background-color: rgba(17, 28, 61, 0.9);
}

.payout-profile-modal__form select {
  background:
    linear-gradient(45deg, transparent 50%, rgba(126, 250, 255, 0.8) 50%) right 17px center / 6px 6px no-repeat,
    linear-gradient(135deg, rgba(126, 250, 255, 0.8) 50%, transparent 50%) right 12px center / 6px 6px no-repeat,
    rgba(17, 28, 61, 0.9);
}

.payout-profile-modal__form input:focus,
.payout-profile-modal__form select:focus,
.payout-profile-modal__form textarea:focus {
  border-color: rgba(126, 250, 255, 0.72);
  box-shadow: 0 0 0 2px rgba(126, 250, 255, 0.12);
}

.payout-profile-modal__address-note {
  border-color: rgba(126, 250, 255, 0.18);
  border-radius: 10px;
  background: rgba(17, 28, 61, 0.82);
  color: rgba(213, 220, 242, 0.9);
}

.payout-profile-modal__address-note::before {
  background: var(--nova-accent-secondary);
  box-shadow: 0 0 12px rgba(126, 250, 255, 0.5);
}

.payout-profile-modal__submit {
  border-radius: 12px;
  background: var(--nova-gradient-primary);
  box-shadow: 0 10px 24px rgba(125, 61, 255, 0.28);
}

.payout-profile-modal__submit:disabled {
  background: linear-gradient(103.24deg, #087b88 0%, #472a8f 47.62%, #7f2379 95.24%);
}

.payout-profile-modal__submit::before {
  background: linear-gradient(180deg, transparent, rgba(10, 18, 43, 0.98));
}

@media (max-width: 1000px) {
  .payout-profile-modal {
    border-radius: 16px 16px 0 0;
  }
}
</style>
