import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { PromoItem, StorageCapabilities } from '../types/promo';
import { isCloudMediaUrl, isLocalServerMediaUrl } from '../utils/cloudSync';
import { formatFileSize } from '../utils/mediaStorage';
import { PromoVisualRenderer } from './PromoVisualRenderer';

export interface MigrationProgressState {
  index: number;
  total: number;
  title: string;
  percentage: number;
}

interface PromoPlaylistGridProps {
  promos: PromoItem[];
  resolvedUrls: Record<string, string>;
  capabilities: StorageCapabilities | null;
  pendingMigrationPromos: PromoItem[];
  migrationProgress: MigrationProgressState | null;
  migrationError: string | null;
  onMigrateLocalMedia: () => void;
  onAddPromo: (type: 'video' | 'image') => void;
  onEditPromo: (promo: PromoItem) => void;
  onDuplicatePromo: (promo: PromoItem) => void;
  onDeletePromo: (id: string) => void;
  onToggleActive: (id: string) => void;
  onMovePromo: (id: string, direction: 'up' | 'down') => void;
  onPreviewPromo: (id: string) => void;
}

export const PromoPlaylistGrid: React.FC<PromoPlaylistGridProps> = ({
  promos,
  resolvedUrls,
  capabilities,
  pendingMigrationPromos,
  migrationProgress,
  migrationError,
  onMigrateLocalMedia,
  onAddPromo,
  onEditPromo,
  onDuplicatePromo,
  onDeletePromo,
  onToggleActive,
  onMovePromo,
  onPreviewPromo,
}) => {
  const [filter, setFilter] = useState<'all' | 'video' | 'image'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = promos.filter((p) => (filter === 'all' ? true : p.type === filter));
  const videoCount = promos.filter((p) => p.type === 'video').length;
  const imageCount = promos.filter((p) => p.type === 'image').length;
  const activeCount = promos.filter((p) => p.active).length;

  const totalPendingBytes = pendingMigrationPromos.reduce(
    (sum, item) => sum + (item.fileSize ?? 0),
    0
  );
  const canMigrate =
    pendingMigrationPromos.length > 0 &&
    Boolean(capabilities?.hasBlob || capabilities?.mode === 'local-disk');

  return (
    <section id="promotions" className="py-10 border-t border-[#E2ECE3]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0E2414]">
              Promotions &amp; Playlist Manager
            </h2>
            <p className="text-sm text-[#43614B] mt-1 font-mono tabular-nums">
              {promos.length} total · {activeCount} active · {videoCount} videos · {imageCount} images
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Filter promotions by media type"
              className="flex items-center gap-1 p-1 bg-[#EBF2EC] rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'all'}
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === 'all'
                    ? 'bg-white text-[#0B4A1E] shadow-xs'
                    : 'text-[#3D5B45] hover:text-[#0B4A1E]'
                }`}
              >
                All ({promos.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'video'}
                onClick={() => setFilter('video')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === 'video'
                    ? 'bg-white text-[#0B4A1E] shadow-xs'
                    : 'text-[#3D5B45] hover:text-[#0B4A1E]'
                }`}
              >
                Videos ({videoCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'image'}
                onClick={() => setFilter('image')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === 'image'
                    ? 'bg-white text-[#0B4A1E] shadow-xs'
                    : 'text-[#3D5B45] hover:text-[#0B4A1E]'
                }`}
              >
                Images ({imageCount})
              </button>
            </div>

            <button
              type="button"
              onClick={() => onAddPromo('video')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white bg-[#0B4A1E] hover:bg-[#083816] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Promo</span>
            </button>
          </div>
        </div>

        {capabilities?.mode === 'unconfigured' && (
          <div className="mb-6 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#78350F]">
                  Cloud Storage Not Connected on Vercel Yet
                </p>
                <p className="text-xs text-[#92400E] mt-1 leading-relaxed">
                  Add <strong>Vercel Blob</strong> (<code>BLOB_READ_WRITE_TOKEN</code>) and{' '}
                  <strong>Upstash Redis</strong> in Vercel Dashboard &rarr; Storage, then redeploy so
                  uploaded videos persist and sync across all devices.
                </p>
              </div>
            </div>
          </div>
        )}

        {canMigrate && (
          <div className="mb-6 rounded-xl border border-[#B7D7BD] bg-[#EEF6EF] p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <CloudUpload className="w-5 h-5 text-[#0B4A1E] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#0E2414]">
                    {capabilities?.hasBlob
                      ? `${pendingMigrationPromos.length} local media item${
                          pendingMigrationPromos.length > 1 ? 's' : ''
                        } ready to upload to Cloud`
                      : `${pendingMigrationPromos.length} browser-only media item${
                          pendingMigrationPromos.length > 1 ? 's' : ''
                        } ready to sync with local server`}
                    {totalPendingBytes > 0 ? ` (${formatFileSize(totalPendingBytes)})` : ''}
                  </p>
                  <p className="text-xs text-[#35533E] mt-1">
                    {capabilities?.hasBlob
                      ? 'Upload these local files to Vercel Cloud Storage so they remain available on Vercel and automatically sync to every device.'
                      : 'Sync your existing browser-stored videos and images to the shared playlist so other devices can view them.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={Boolean(migrationProgress)}
                onClick={onMigrateLocalMedia}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-white bg-[#0B4A1E] hover:bg-[#083816] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" />
                <span>
                  {migrationProgress
                    ? `Uploading ${migrationProgress.index}/${migrationProgress.total}...`
                    : capabilities?.hasBlob
                    ? 'Upload & Sync to Cloud'
                    : 'Sync Local Media'}
                </span>
              </button>
            </div>

            {migrationProgress && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs font-medium text-[#0B4A1E]">
                  <span className="truncate pr-3">
                    Uploading {migrationProgress.index} of {migrationProgress.total}:{' '}
                    {migrationProgress.title}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    {migrationProgress.percentage}%
                  </span>
                </div>
                <div className="w-full h-2 bg-white rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0B4A1E] transition-all duration-200"
                    style={{ width: `${migrationProgress.percentage}%` }}
                  />
                </div>
              </div>
            )}

            {migrationError && (
              <p className="text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {migrationError}
              </p>
            )}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="bg-white border border-[#D8E4DA] rounded-xl p-10 text-center">
            <p className="font-display font-semibold text-lg text-[#112416]">
              No {filter === 'all' ? 'promotions' : `${filter} promotions`} yet
            </p>
            <p className="text-sm text-[#4A6852] mt-1 max-w-md mx-auto">
              Upload a local video or image file, or paste a media URL to include it in the SIBS Mart showcase and screensaver.
            </p>
            <div className="flex items-center justify-center gap-3 mt-5">
              <button
                type="button"
                onClick={() => onAddPromo('video')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B4A1E] hover:bg-[#083816] rounded-lg transition-colors cursor-pointer"
              >
                <Film className="w-4 h-4" />
                <span>Insert Video</span>
              </button>
              <button
                type="button"
                onClick={() => onAddPromo('image')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#0B4A1E] bg-[#F2F7F2] border border-[#C7D8C9] hover:border-[#0B4A1E] rounded-lg transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Insert Image</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((promo) => {
              const globalIdx = promos.findIndex((p) => p.id === promo.id);
              const isDeleting = confirmDeleteId === promo.id;

              return (
                <article
                  key={promo.id}
                  className={`bg-white/92 backdrop-blur-xs border rounded-xl overflow-hidden flex flex-col transition-colors ${
                    promo.active ? 'border-[#D5E2D7]' : 'border-[#E4EBE5] opacity-75'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (promo.active) onPreviewPromo(promo.id);
                    }}
                    className="relative aspect-video w-full bg-[#09150D] text-left overflow-hidden group cursor-pointer"
                    title={promo.active ? 'Preview this promotion on main stage' : 'Paused promotion'}
                  >
                    <PromoVisualRenderer
                      promo={promo}
                      resolvedUrl={promo.mediaId ? resolvedUrls[promo.mediaId] : undefined}
                      isPlaying={false}
                      muted
                    />
                  </button>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#4A6852] font-mono tabular-nums">
                        <span className="truncate">
                          #{globalIdx + 1} · {promo.type === 'video' ? 'Video' : 'Image'} ·{' '}
                          {promo.type === 'video' && promo.playFullVideo
                            ? 'Full length'
                            : `${promo.durationSec}s`}
                          {promo.fileSize ? ` · ${formatFileSize(promo.fileSize)}` : ''}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0 font-sans">
                          {promo.sourceKind === 'uploaded' && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                isCloudMediaUrl(promo.mediaUrl)
                                  ? 'bg-[#EEF5EF] text-[#0B4A1E]'
                                  : isLocalServerMediaUrl(promo.mediaUrl)
                                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                              }`}
                            >
                              {isCloudMediaUrl(promo.mediaUrl)
                                ? 'Cloud'
                                : isLocalServerMediaUrl(promo.mediaUrl)
                                ? 'Local'
                                : 'Browser'}
                            </span>
                          )}
                          <span
                            className={`font-semibold ${
                              promo.active ? 'text-[#0B4A1E]' : 'text-[#748A7A]'
                            }`}
                          >
                            {promo.active ? 'Active' : 'Paused'}
                          </span>
                        </div>
                      </div>

                      <h3 className="font-display font-semibold text-base text-[#112416] mt-1.5 line-clamp-1">
                        {promo.title || 'Untitled Promotion'}
                      </h3>

                      <p className="text-xs text-[#4A6852] mt-1 line-clamp-2 min-h-[2rem]">
                        {promo.subtitle ||
                          (promo.fileName ? `Source: ${promo.fileName}` : 'No description provided.')}
                      </p>
                    </div>

                    {isDeleting ? (
                      <div className="pt-3 border-t border-[#E8EFE9] flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#991B1B]">
                          Delete this promo?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#35533E] bg-[#F2F6F2] rounded-md hover:bg-[#E5ECE6] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeletePromo(promo.id);
                            }}
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#B91C1C] rounded-md hover:bg-[#991B1B] cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-[#E8EFE9] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditPromo(promo)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] text-xs font-semibold text-[#0B4A1E] bg-[#EEF5EF] hover:bg-[#DFECE1] rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleActive(promo.id)}
                            title={promo.active ? 'Pause from screensaver' : 'Activate in screensaver'}
                            aria-label={promo.active ? 'Pause promotion' : 'Activate promotion'}
                            className="p-1.5 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#3D5B45] hover:bg-[#F1F6F2] transition-colors cursor-pointer"
                          >
                            {promo.active ? (
                              <Eye className="w-4 h-4" />
                            ) : (
                              <EyeOff className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onDuplicatePromo(promo)}
                            title="Duplicate promotion"
                            aria-label="Duplicate promotion"
                            className="p-1.5 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#3D5B45] hover:bg-[#F1F6F2] transition-colors cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onMovePromo(promo.id, 'up')}
                            disabled={globalIdx === 0}
                            title="Move earlier"
                            aria-label="Move promotion earlier"
                            className="p-1.5 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#3D5B45] hover:bg-[#F1F6F2] disabled:opacity-30 transition-colors cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMovePromo(promo.id, 'down')}
                            disabled={globalIdx === promos.length - 1}
                            title="Move later"
                            aria-label="Move promotion later"
                            className="p-1.5 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#3D5B45] hover:bg-[#F1F6F2] disabled:opacity-30 transition-colors cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(promo.id)}
                            title="Delete promotion"
                            aria-label="Delete promotion"
                            className="p-1.5 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#991B1B] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
