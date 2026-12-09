<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class KendalaLapangan extends Model
{
    use HasFactory;

    public const STATUS_AKTIF = 'Aktif';

    public const STATUS_RESOLVED = 'Resolved';

    protected $table = 'kendala_lapangan';

    protected $primaryKey = 'id_kendala';

    protected $fillable = [
        'id_progres',
        'id_proyek',
        'judul_kendala',
        'tanggal_kejadian',
        'kategori_kendala',
        'tingkat_keparahan',
        'deskripsi_kendala',
        'estimasi_hari_tertunda',
        'status_penanganan',
        'penanggung_jawab',
        'tanggal_resolved',
        'catatan_penyelesaian',
        'path_foto',
        'foto_paths',
    ];

    protected function casts(): array
    {
        return [
            'tanggal_kejadian' => 'date:Y-m-d',
            'tanggal_resolved' => 'date:Y-m-d',
            'estimasi_hari_tertunda' => 'integer',
            'foto_paths' => 'array',
        ];
    }

    public function proyek(): BelongsTo
    {
        return $this->belongsTo(Proyek::class, 'id_proyek', 'id_proyek');
    }

    public function progresFisik(): BelongsTo
    {
        return $this->belongsTo(ProgresFisik::class, 'id_progres', 'id_progres');
    }
}
