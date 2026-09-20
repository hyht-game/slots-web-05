interface BindPlayerProfileBody {
  city: string
  country: string
  date_of_birth: string
  state: string
  username?: string
  zip_code: string
}

export interface UpdatePayoutProfileBody {
  address: string
  city: string
  country: string
  date_of_birth: string
  email: string
  first_name: string
  last_name: string
  phone: string
  state: string
  zip_code: string
}

interface UpdatePayoutProfileResponseData {
  address?: string
  city?: string
  country?: string
  date_of_birth?: string
  email?: string
  first_name?: string
  last_name?: string
  phone?: string
  state?: string
  updatedAt?: number | string
  updated_at?: number | string
  zip_code?: string
}

export function usePlayerProfile() {
  const { game } = useApiRequest()
  const bindPlayerProfilePending = useState('player-profile-bind-pending', () => false)
  const bindPlayerProfileError = useState<string | null>('player-profile-bind-error', () => null)
  const updatePayoutProfilePending = useState('payout-profile-update-pending', () => false)
  const updatePayoutProfileError = useState<string | null>('payout-profile-update-error', () => null)

  async function bindPlayerProfile(body: BindPlayerProfileBody) {
    bindPlayerProfilePending.value = true
    bindPlayerProfileError.value = null

    try {
      const response = await game.post<ApiEnvelope>('/player/profile/bind', body, { silent: true })
      assertApiSuccessResponse(response, 'Unable to bind profile.')
      return response.data
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to bind profile.')
      bindPlayerProfileError.value = message
      throw new Error(message)
    } finally {
      bindPlayerProfilePending.value = false
    }
  }

  async function updatePayoutProfile(body: UpdatePayoutProfileBody) {
    updatePayoutProfilePending.value = true
    updatePayoutProfileError.value = null

    try {
      const response = await game.post<ApiEnvelope<UpdatePayoutProfileResponseData>, UpdatePayoutProfileBody>(
        '/player/profile/payout-profile/update',
        body,
        { silent: true },
      )
      assertApiSuccessResponse(response, 'Unable to update payout profile.')
      return response.data
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to update payout profile.')
      updatePayoutProfileError.value = message
      throw new Error(message)
    } finally {
      updatePayoutProfilePending.value = false
    }
  }

  return {
    bindPlayerProfile,
    bindPlayerProfileError,
    bindPlayerProfilePending,
    updatePayoutProfile,
    updatePayoutProfileError,
    updatePayoutProfilePending,
  }
}
