import { apiRequest } from '../../shared/api/apiClient'

export type ContractorCompanyProfile = {
  companyName: string
  hasLogo: boolean
  logoDataUrl: string | null
  logoUpdatedAtUtc: string | null
}

export async function getCompanyProfile(): Promise<ContractorCompanyProfile> {
  return apiRequest<ContractorCompanyProfile>('/api/contractor/company-profile', {
    method: 'GET',
  })
}

export async function updateCompanyProfile(input: { companyName: string },
): Promise<ContractorCompanyProfile> {
  return apiRequest<ContractorCompanyProfile>('/api/contractor/company-profile', {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export async function uploadCompanyLogo(file: File): Promise<ContractorCompanyProfile> {
  const formData = new FormData()
  formData.append('file', file)

  return apiRequest<ContractorCompanyProfile>('/api/contractor/company-profile/logo', {
    method: 'POST',
    body: formData,
  })
}

export async function removeCompanyLogo(): Promise<void> {
  await apiRequest<null>('/api/contractor/company-profile/logo', {
    method: 'DELETE',
  })
}
