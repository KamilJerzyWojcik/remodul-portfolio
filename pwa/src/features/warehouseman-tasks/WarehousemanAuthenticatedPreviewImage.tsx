import { ImageIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'

export function WarehousemanAuthenticatedPreviewImage({
  alt,
  previewUrl,
  testId,
  className = 'aspect-[4/3] w-full rounded-2xl border border-border object-cover',
  placeholderClassName = 'flex aspect-[4/3] items-center justify-center rounded-2xl border border-border bg-surface-2 text-muted',
}: {
  alt: string
  previewUrl: string | null
  testId?: string
  className?: string
  placeholderClassName?: string
}) {
  const { session } = useAuth()
  const [image, setImage] = useState<{ previewUrl: string; objectUrl: string } | null>(null)

  useEffect(() => {
    if (!previewUrl || !session) {
      return undefined
    }

    let disposed = false
    let createdUrl: string | null = null

    void fetch(previewUrl, { credentials: 'include' })
      .then((response) => {
        if (!response.ok) {
          throw new Error('preview_unavailable')
        }
        return response.blob()
      })
      .then((blob) => {
        if (disposed) {
          return
        }

        createdUrl = URL.createObjectURL(blob)
        setImage({ previewUrl, objectUrl: createdUrl })
      })
      .catch(() => {
        if (!disposed) {
          setImage((current) => (current?.previewUrl === previewUrl ? null : current))
        }
      })

    return () => {
      disposed = true
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl)
      }
    }
  }, [previewUrl, session])

  const objectUrl = previewUrl && session && image?.previewUrl === previewUrl ? image.objectUrl : null

  if (!objectUrl) {
    return (
      <div data-testid={testId} className={placeholderClassName}>
        <ImageIcon className="h-8 w-8" />
      </div>
    )
  }

  return <img data-testid={testId} src={objectUrl} alt={alt} className={className} />
}
