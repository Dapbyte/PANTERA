<?php

namespace App\Http\Requests;

use App\Models\Proyek;
use App\Support\Tanggal;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateProjectFinanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Validasi pengisian dan pembaruan data finansial proyek oleh Keuangan.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'nilai_kontrak' => ['required', 'numeric', 'gt:0'],
            'total_pagu' => ['required', 'numeric', 'gte:0'],
            'termin' => ['required', 'array', 'min:1'],
            'termin.*.id_termin' => ['nullable', 'integer'],
            'termin.*.nomor_termin' => ['required', 'integer', 'min:1', 'distinct'],
            'termin.*.target_persentase' => ['required', 'numeric', 'min:0', 'max:100'],
            'termin.*.nilai_tagihan' => ['required', 'numeric', 'gt:0'],
            'termin.*.tenggat_waktu' => ['required', 'date'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'nilai_kontrak.required' => 'Nilai kontrak wajib diisi.',
            'nilai_kontrak.gt' => 'Nilai kontrak harus lebih besar dari 0.',
            'total_pagu.required' => 'Total pagu RAB wajib diisi.',
            'termin.required' => 'Jadwal termin wajib diisi.',
            'termin.min' => 'Jadwal termin minimal memiliki 1 tahapan.',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            if ($v->errors()->isNotEmpty()) {
                return;
            }

            $nilaiKontrak = (float) $this->input('nilai_kontrak');
            $terminList = $this->input('termin', []);
            if (! is_array($terminList) || empty($terminList)) {
                return;
            }

            $idProyek = (int) $this->route('id_proyek');
            $proyek = Proyek::find($idProyek);
            $tanggalMulai = Tanggal::format($proyek?->tanggal_mulai);
            $tanggalSelesai = Tanggal::format($proyek?->tanggal_selesai);

            $totalTagihanTermin = 0.0;
            foreach ($terminList as $index => $termin) {
                $totalTagihanTermin += (float) ($termin['nilai_tagihan'] ?? 0);
                $tenggat = isset($termin['tenggat_waktu']) ? substr((string) $termin['tenggat_waktu'], 0, 10) : null;

                if ($tenggat && $tanggalMulai && $tanggalSelesai) {
                    if ($tenggat < $tanggalMulai || $tenggat > $tanggalSelesai) {
                        $nomorTermin = $termin['nomor_termin'] ?? ($index + 1);
                        $v->errors()->add(
                            "termin.{$index}.tenggat_waktu",
                            "Tenggat waktu termin ke-{$nomorTermin} ({$tenggat}) harus berada dalam rentang proyek ({$tanggalMulai} s/d {$tanggalSelesai})."
                        );
                    }
                }
            }

            if (abs($totalTagihanTermin - $nilaiKontrak) > 0.01) {
                $v->errors()->add(
                    'termin',
                    'Akumulasi nilai tagihan termin (Rp '.number_format($totalTagihanTermin, 2, ',', '.').') wajib sama persis dengan nilai kontrak (Rp '.number_format($nilaiKontrak, 2, ',', '.').').'
                );
            }
        });
    }
}
