<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Proyek extends Model
{
    use HasFactory;

    public const STATUS_MENUNGGU_KEUANGAN = 'Menunggu Data Keuangan';

    public const STATUS_AKTIF = 'Aktif';

    public const STATUS_DITUNDA = 'Ditunda';

    public const STATUS_SELESAI = 'Selesai';

    public const STATUS_DIBATALKAN = 'Dibatalkan';

    protected $table = 'proyek';

    protected $primaryKey = 'id_proyek';

    protected $fillable = [
        'id_pembuat',
        'kode_proyek',
        'nama_proyek',
        'dinas_pemberi_kerja',
        'lokasi',
        'latitude',
        'longitude',
        'deskripsi',
        'nilai_kontrak',
        'tanggal_mulai',
        'tanggal_selesai',
        'status_proyek',
        'alasan_pembatalan',
        'dibatalkan_pada',
        'dibatalkan_oleh',
    ];

    protected function casts(): array
    {
        return [
            'nilai_kontrak' => 'decimal:2',
            'latitude' => 'float',
            'longitude' => 'float',
            'tanggal_mulai' => 'date',
            'tanggal_selesai' => 'date',
            'dibatalkan_pada' => 'datetime',
        ];
    }

    public function isClosed(): bool
    {
        return in_array($this->status_proyek, [self::STATUS_SELESAI, self::STATUS_DIBATALKAN], true);
    }

    /**
     * Gerbang tunggal kesiapan finansial proyek sebelum fitur berangka (material/termin/kredit) aktif.
     */
    public function isFinanciallyReady(): bool
    {
        return $this->status_proyek !== self::STATUS_MENUNGGU_KEUANGAN
            && $this->nilai_kontrak !== null
            && (float) $this->nilai_kontrak > 0
            && $this->rab()->exists()
            && $this->termin()->exists();
    }

    /** @return BelongsTo<User, $this> */
    public function pembuat(): BelongsTo
    {
        return $this->belongsTo(User::class, 'id_pembuat', 'id_pengguna');
    }

    /** @return BelongsTo<User, $this> */
    public function dibatalkanOleh(): BelongsTo
    {
        return $this->belongsTo(User::class, 'dibatalkan_oleh', 'id_pengguna');
    }

    /** @return HasOne<Rab, $this> */
    public function rab(): HasOne
    {
        return $this->hasOne(Rab::class, 'id_proyek', 'id_proyek');
    }

    /** @return HasMany<Termin, $this> */
    public function termin(): HasMany
    {
        return $this->hasMany(Termin::class, 'id_proyek', 'id_proyek');
    }

    /** @return HasMany<ArsipDokumen, $this> */
    public function arsipDokumen(): HasMany
    {
        return $this->hasMany(ArsipDokumen::class, 'id_proyek', 'id_proyek');
    }

    /** @return HasMany<RequestMaterial, $this> */
    public function requestMaterial(): HasMany
    {
        return $this->hasMany(RequestMaterial::class, 'id_proyek', 'id_proyek');
    }

    /** @return HasMany<ProgresFisik, $this> */
    public function progresFisik(): HasMany
    {
        return $this->hasMany(ProgresFisik::class, 'id_proyek', 'id_proyek');
    }

    /** @return HasMany<KendalaLapangan, $this> */
    public function kendalaLapangan(): HasMany
    {
        return $this->hasMany(KendalaLapangan::class, 'id_proyek', 'id_proyek');
    }

    /** @return HasMany<FasilitasKredit, $this> */
    public function fasilitasKredit(): HasMany
    {
        return $this->hasMany(FasilitasKredit::class, 'id_proyek', 'id_proyek');
    }

    public function adminLapanganAkses(): BelongsToMany
    {
        return $this->belongsToMany(
            User::class,
            'proyek_pengguna',
            'id_proyek',
            'id_pengguna'
        )->withTimestamps();
    }
}
