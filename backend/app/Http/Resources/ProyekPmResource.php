<?php

namespace App\Http\Resources;

use App\Models\Proyek;
use App\Support\Tanggal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Allowlist serializer proyek khusus peran ProjectManager tanpa satu pun field finansial.
 *
 * @mixin Proyek
 */
final class ProyekPmResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $terminBerjalan = $this->termin
            ->sortBy('nomor_termin')
            ->firstWhere('status_penagihan', '!=', 'SP2D cair')
            ?? $this->termin->sortBy('nomor_termin')->last();

        $progresTerakhir = $this->progresFisik
            ->sortByDesc('id_progres')
            ->sortByDesc('tanggal_lapor')
            ->first();

        return [
            'id_proyek' => (int) $this->id_proyek,
            'id_pembuat' => (int) $this->id_pembuat,
            'kode_proyek' => (string) $this->kode_proyek,
            'nama_proyek' => (string) $this->nama_proyek,
            'dinas_pemberi_kerja' => (string) $this->dinas_pemberi_kerja,
            'lokasi' => $this->lokasi,
            'deskripsi' => $this->deskripsi,
            'tanggal_mulai' => Tanggal::format($this->tanggal_mulai),
            'tanggal_selesai' => Tanggal::format($this->tanggal_selesai),
            'status_proyek' => (string) $this->status_proyek,
            'alasan_pembatalan' => $this->alasan_pembatalan,
            'dibatalkan_pada' => Tanggal::format($this->dibatalkan_pada),
            'dibatalkan_oleh_nama' => $this->relationLoaded('dibatalkanOleh') ? $this->dibatalkanOleh?->nama : null,
            'siap_keuangan' => $this->isFinanciallyReady(),
            'pembuat' => $this->relationLoaded('pembuat') && $this->pembuat ? [
                'id_pengguna' => (int) $this->pembuat->id_pengguna,
                'nama' => (string) $this->pembuat->nama,
                'email' => (string) $this->pembuat->email,
            ] : null,
            'posisi_termin_berjalan' => $terminBerjalan ? [
                'id_termin' => (int) $terminBerjalan->id_termin,
                'nomor_termin' => (int) $terminBerjalan->nomor_termin,
                'target_persentase' => (float) $terminBerjalan->target_persentase,
                'tenggat_waktu' => Tanggal::format($terminBerjalan->tenggat_waktu),
                'status_penagihan' => (string) $terminBerjalan->status_penagihan,
            ] : null,
            'progres_fisik_terakhir' => [
                'persentase_realisasi' => $progresTerakhir ? (float) $progresTerakhir->persentase_realisasi : 0.0,
                'tanggal_lapor' => Tanggal::format($progresTerakhir?->tanggal_lapor),
            ],
            'created_at' => $this->created_at?->toDateTimeString(),
        ];
    }
}
