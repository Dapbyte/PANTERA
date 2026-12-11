<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Nama tabel di database.
     *
     * @var string
     */
    protected $table = 'pengguna';

    /**
     * Primary key tabel.
     *
     * @var string
     */
    protected $primaryKey = 'id_pengguna';

    /**
     * Kolom yang dapat diisi secara mass-assignment.
     *
     * @var list<string>
     */
    protected $fillable = [
        'nama',
        'email',
        'password_hash',
        'peran',
        'status_aktif',
        'must_change_password',
        'lokasi_tugas',
        'nomor_kontak',
        'divisi',
    ];

    /**
     * Atribut yang disembunyikan saat serialisasi JSON.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password_hash',
        'remember_token',
        'batas_verifikasi_kas',
        'batas_approval_nominal',
    ];

    /**
     * Nama kolom password untuk autentikasi Laravel.
     */
    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    /**
     * Casting tipe data atribut.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status_aktif' => 'boolean',
            'must_change_password' => 'boolean',
            'password_hash' => 'hashed',
        ];
    }

    /**
     * Helper cek peran.
     */
    public const ROLES = ['Administrator', 'Direktur', 'Keuangan', 'ProjectManager'];

    public function isAdministrator(): bool
    {
        return $this->peran === 'Administrator';
    }

    public function isProjectManager(): bool
    {
        return $this->peran === 'ProjectManager';
    }

    public function isKeuangan(): bool
    {
        return $this->peran === 'Keuangan';
    }

    public function isDirektur(): bool
    {
        return $this->peran === 'Direktur';
    }

    /**
     * Cek apakah user diizinkan mengakses suatu proyek (isolasi kepemilikan id_pembuat untuk PM).
     */
    public function canAccessProyek(int $idProyek): bool
    {
        if ($this->isAdministrator()) {
            return false;
        }

        if ($this->isDirektur() || $this->isKeuangan()) {
            return true;
        }

        return Proyek::where('id_proyek', $idProyek)
            ->where('id_pembuat', $this->id_pengguna)
            ->exists();
    }

    /**
     * Daftar ID proyek yang boleh diakses (null untuk Direktur/Keuangan, [] untuk Administrator, milik sendiri untuk PM).
     *
     * @return list<int>|null
     */
    public function allowedProyekIds(): ?array
    {
        if ($this->isAdministrator()) {
            return [];
        }

        if (! $this->isProjectManager()) {
            return null;
        }

        return Proyek::where('id_pembuat', $this->id_pengguna)
            ->pluck('id_proyek')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();
    }

    /**
     * Relasi akses proyek khusus Admin Lapangan (GLB-14).
     */
    public function proyekAkses(): BelongsToMany
    {
        return $this->belongsToMany(
            Proyek::class,
            'proyek_pengguna',
            'id_pengguna',
            'id_proyek'
        )->withTimestamps();
    }

    /**
     * Relasi ke Proyek yang dibuat oleh user ini.
     */
    public function proyekDibuat(): HasMany
    {
        return $this->hasMany(Proyek::class, 'id_pembuat', 'id_pengguna');
    }

    /**
     * Relasi ke Arsip yang dicatat oleh user ini.
     */
    public function arsipDicatat(): HasMany
    {
        return $this->hasMany(ArsipDokumen::class, 'id_pencatat', 'id_pengguna');
    }

    /**
     * Relasi ke Request Material yang diajukan oleh user ini.
     */
    public function materialDiajukan(): HasMany
    {
        return $this->hasMany(RequestMaterial::class, 'id_pengaju', 'id_pengguna');
    }

    /**
     * Relasi ke Progres Fisik yang dilaporkan oleh user ini.
     */
    public function progresDilaporkan(): HasMany
    {
        return $this->hasMany(ProgresFisik::class, 'id_pelapor', 'id_pengguna');
    }

    /**
     * Relasi ke Request Material yang diperiksa oleh Keuangan.
     */
    public function materialDiperiksaKeuangan(): HasMany
    {
        return $this->hasMany(RequestMaterial::class, 'id_validator', 'id_pengguna');
    }

    /**
     * Relasi ke Request Material yang disetujui oleh Direktur.
     */
    public function materialDisetujuiDirektur(): HasMany
    {
        return $this->hasMany(RequestMaterial::class, 'id_direktur', 'id_pengguna');
    }

    /**
     * Relasi ke Transaksi Pembelian yang disetujui oleh user ini.
     */
    public function transaksiPembelian(): HasMany
    {
        return $this->hasMany(TransaksiPembelian::class, 'id_direktur', 'id_pengguna');
    }

    /**
     * Relasi ke Fasilitas Kredit yang dicatat oleh user ini.
     */
    public function fasilitasKredit(): HasMany
    {
        return $this->hasMany(FasilitasKredit::class, 'id_pencatat', 'id_pengguna');
    }

    /**
     * Relasi ke Riwayat Revisi Material yang dibuat oleh user ini.
     */
    public function riwayatRevisiMaterial(): HasMany
    {
        return $this->hasMany(RiwayatRevisiMaterial::class, 'id_pengguna', 'id_pengguna');
    }

    /**
     * Relasi ke status pembacaan notifikasi per modul.
     */
    public function notifikasiBaca(): HasMany
    {
        return $this->hasMany(NotifikasiBaca::class, 'id_pengguna', 'id_pengguna');
    }
}
