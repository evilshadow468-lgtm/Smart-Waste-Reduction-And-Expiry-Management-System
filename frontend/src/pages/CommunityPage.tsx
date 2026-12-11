import {
  Building2,
  CheckCircle2,
  Gift,
  HandHeart,
  Phone,
  Plus,
  Share2,
  User,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { getStoredUser } from '../api/authService'
import {
  actOnCommunityPost,
  createCommunityPost,
  getCommunityPosts,
} from '../api/pantryService'
import type { CommunityPost } from '../types'

interface SharePrefillState {
  sourceItemId?: string
  prefillTitle?: string
  prefillQuantity?: string
  prefillDescription?: string
}

type PostTypeFilter = 'all' | 'giveaway' | 'request'

function parsePostTimestampMs(rawTimestamp: string): number {
  if (!rawTimestamp) return 0
  const normalized = rawTimestamp.endsWith(' UTC')
    ? rawTimestamp.replace(' ', 'T').replace(' UTC', 'Z')
    : rawTimestamp
  const ms = new Date(normalized).getTime()
  return Number.isNaN(ms) ? 0 : ms
}

function formatPostTimestampIST(rawTimestamp: string): string {
  if (!rawTimestamp) return ''

  const normalized = rawTimestamp.endsWith(' UTC')
    ? rawTimestamp.replace(' ', 'T').replace(' UTC', 'Z')
    : rawTimestamp

  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) {
    return rawTimestamp
  }

  const diffMs = Date.now() - parsed.getTime()
  const diffMins = Math.floor(diffMs / 60000)

  if (diffMs >= 0 && diffMins < 1) {
    return 'Just now'
  }
  if (diffMs >= 0 && diffMins < 60) {
    return `${diffMins} min${diffMins === 1 ? '' : 's'} ago`
  }

  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(parsed)

  return `${formatted} IST`
}

export function CommunityPage() {
  const { t } = useTranslation()
  const location = useLocation()
  const currentUser = getStoredUser()
  const isOrphanage = currentUser?.role === 'orphanage'

  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [typeFilter, setTypeFilter] = useState<PostTypeFilter>('all')
  const [showComposer, setShowComposer] = useState(false)
  const [sourceItemId, setSourceItemId] = useState<string | undefined>(undefined)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [quantityLabel, setQuantityLabel] = useState('500g')
  const [postType, setPostType] = useState<'giveaway' | 'request'>('giveaway')
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    void getCommunityPosts().then(setPosts)
  }, [])

  useEffect(() => {
    const state = location.state as SharePrefillState | null
    if (state?.prefillTitle) {
      setShowComposer(true)
      setPostType('giveaway')
      setSourceItemId(state.sourceItemId)
      setTitle(state.prefillTitle)
      if (state.prefillQuantity) {
        setQuantityLabel(state.prefillQuantity)
      }
      if (state.prefillDescription) {
        setDescription(state.prefillDescription)
      }
    }
  }, [location.state])

  const giveawayCount = useMemo(
    () => posts.filter((p) => p.type === 'giveaway').length,
    [posts],
  )

  const requestCount = useMemo(
    () => posts.filter((p) => p.type === 'request').length,
    [posts],
  )

  const visiblePosts = useMemo(() => {
    const filtered =
      typeFilter === 'all'
        ? posts
        : posts.filter((post) => post.type === typeFilter)

    // Priority: open (uncompleted) posts first, then completed; latest first within each group
    return [...filtered].sort((a, b) => {
      const aOpen = a.status === 'open' ? 0 : 1
      const bOpen = b.status === 'open' ? 0 : 1
      if (aOpen !== bOpen) return aOpen - bOpen
      return (
        parsePostTimestampMs(b.createdAt) - parsePostTimestampMs(a.createdAt)
      )
    })
  }, [posts, typeFilter])

  const handleAction = async (postId: string) => {
    setActionError(null)
    const actor =
      (isOrphanage ? currentUser?.orphanageName : currentUser?.name) ||
      currentUser?.name ||
      'Member'
    try {
      const updated = await actOnCommunityPost(postId, actor)
      if (updated) {
        setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)))
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to complete action.',
      )
    }
  }

  const handleCreatePost = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return

    const effectiveType: 'giveaway' | 'request' = isOrphanage
      ? postType
      : 'giveaway'
    const posterName = currentUser?.name || 'Member'
    const contact = currentUser?.phone || 'No contact provided'

    const created = await createCommunityPost({
      sourceItemId,
      type: effectiveType,
      title: title.trim(),
      description: description.trim() || 'Available for quick pickup.',
      quantityLabel: quantityLabel.trim() || '1 portion',
      postedBy: posterName,
      contactNumber: contact,
      location: contact,
      expiresInLabel:
        effectiveType === 'giveaway' ? 'Best within 24h' : undefined,
    })

    setPosts((prev) => [created, ...prev])
    setSourceItemId(undefined)
    setTitle('')
    setDescription('')
    setShowComposer(false)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            {t('community.title')}
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            {t('community.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSourceItemId(undefined)
            setPostType('giveaway')
            setShowComposer((prev) => !prev)
          }}
          className="flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          {isOrphanage ? (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>Post</span>
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5" />
              <span>Share</span>
            </>
          )}
        </button>
      </div>

      {/* Filter Pills: All / Giveaways / Requests */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setTypeFilter('all')}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            typeFilter === 'all'
              ? 'bg-stone-900 text-white'
              : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
          }`}
        >
          All ({posts.length})
        </button>
        <button
          type="button"
          onClick={() => setTypeFilter('giveaway')}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            typeFilter === 'giveaway'
              ? 'bg-emerald-600 text-white'
              : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
          }`}
        >
          {t('community.giveaway')} ({giveawayCount})
        </button>
        <button
          type="button"
          onClick={() => setTypeFilter('request')}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            typeFilter === 'request'
              ? 'bg-sky-600 text-white'
              : 'border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
          }`}
        >
          {t('community.request')} ({requestCount})
        </button>
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {actionError}
        </div>
      )}

      {showComposer && (
        <form
          onSubmit={(e) => void handleCreatePost(e)}
          className="space-y-2.5 rounded-2xl border border-emerald-200 bg-white p-3.5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-800">
              {isOrphanage ? t('community.newPostTitle') : 'Share Surplus Food'}
            </span>
            {isOrphanage && (
              <div className="flex rounded-lg bg-stone-100 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setPostType('giveaway')}
                  className={`rounded-md px-2 py-1 ${
                    postType === 'giveaway'
                      ? 'bg-emerald-600 text-white'
                      : 'text-stone-600'
                  }`}
                >
                  {t('community.giveaway')}
                </button>
                <button
                  type="button"
                  onClick={() => setPostType('request')}
                  className={`rounded-md px-2 py-1 ${
                    postType === 'request'
                      ? 'bg-sky-600 text-white'
                      : 'text-stone-600'
                  }`}
                >
                  {t('community.request')}
                </button>
              </div>
            )}
          </div>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Extra 4 Chapatis & Dal"
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:bg-white"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={quantityLabel}
              onChange={(e) => setQuantityLabel(e.target.value)}
              placeholder="Quantity (e.g. 500g)"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs outline-none focus:border-emerald-500 focus:bg-white"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Pickup note..."
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            {isOrphanage ? t('community.postBtn') : 'Share Food'}
          </button>
        </form>
      )}

      <section className="space-y-3">
        {visiblePosts.map((post) => {
          const isGiveaway = post.type === 'giveaway'
          const isDone = post.status !== 'open'
          const isOwnPost = Boolean(
            currentUser?.id && post.userId && post.userId === currentUser.id,
          )
          const contactDisplay = post.contactNumber || post.location
          const timeDisplay = formatPostTimestampIST(post.createdAt)

          return (
            <article
              key={post.id}
              className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    isGiveaway
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-sky-50 text-sky-700 border border-sky-200'
                  }`}
                >
                  {isGiveaway ? (
                    <Gift className="h-3 w-3" />
                  ) : (
                    <HandHeart className="h-3 w-3" />
                  )}
                  {isGiveaway ? t('community.giveaway') : t('community.request')}
                </span>

                <span className="text-[11px] font-medium text-stone-400">
                  {timeDisplay}
                </span>
              </div>

              <h3 className="mt-2 text-sm font-bold text-stone-900">
                {post.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                {post.description}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                  <User className="h-3 w-3" />
                  {post.postedBy}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                  <Phone className="h-3 w-3" />
                  {contactDisplay}
                </span>
                <span className="rounded-md bg-stone-100 px-2 py-0.5 font-semibold text-stone-700">
                  {post.quantityLabel}
                </span>
                {post.expiresInLabel && (
                  <span className="rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                    {post.expiresInLabel}
                  </span>
                )}
              </div>

              <div className="mt-3 border-t border-stone-100 pt-2.5">
                {isDone ? (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl bg-stone-100 py-2 text-xs font-semibold text-stone-600">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>
                      {post.status === 'claimed'
                        ? t('community.claimed', {
                            name: post.claimedBy ?? 'Orphanage',
                          })
                        : t('community.fulfilled', {
                            name: post.claimedBy ?? 'Member',
                          })}
                    </span>
                  </div>
                ) : isOwnPost ? (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 py-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>
                      {isGiveaway ? 'Shared by you' : 'Requested by you'}
                    </span>
                  </div>
                ) : isGiveaway ? (
                  isOrphanage ? (
                    <button
                      type="button"
                      onClick={() => void handleAction(post.id)}
                      className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                    >
                      {t('community.claimBtn')}
                    </button>
                  ) : (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 py-2 text-xs font-semibold text-indigo-800">
                      <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Available for Orphanages to Claim</span>
                    </div>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleAction(post.id)}
                    className="w-full rounded-xl bg-sky-600 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-700"
                  >
                    {t('community.fulfillBtn')}
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </section>
    </div>
  )
}