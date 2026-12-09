<?php

namespace App\Http\Requests;

use App\Models\Proyek;
use App\Support\Tanggal;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateProyekRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Validasi pembaruan metadata non-finansial proyek oleh ProjectManager pemiliknya.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'nama_proyek' => ['sometimes', 'required', 'string', 'max:255'],
            'dinas_pemberi_kerja' => ['sometimes', 'required', 'string', 'max:255'],
            'lokasi' => ['sometimes', 'required', 'string', 'max:255'],
            'deskripsi' => ['nullable', 'string', 'max:2000'],
            'tanggal_mulai' => ['sometimes', 'required', 'date'],
            'tanggal_selesai' => ['sometimes', 'required', 'date', 'after_or_equal:tanggal_mulai'],
            'status_proyek' => ['sometimes', 'in:Aktif,Ditunda,Selesai'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'nama_proyek.required' => 'Nama proyek wajib diisi.',
            'dinas_pemberi_kerja.required' => 'Dinas pemberi kerja wajib diisi.',
            'lokasi.required' => 'Lokasi proyek wajib diisi.',
            'tanggal_selesai.after_or_equal' => 'Tanggal selesai harus sama atau setelah tanggal mulai.',
            'status_proyek.in' => 'Status proyek harus Aktif, Ditunda, atau Selesai.',
        ];
    }

    /**
     * Jaga konsistensi rentang tanggal proyek terhadap termin Keuangan & cegah bypass aktivasi.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            if ($v->errors()->isNotEmpty()) {
                return;
            }

            $idProyek = (int) $this->route('id_proyek');
            $proyek = Proyek::find($idProyek);
            if (! $proyek) {
                return;
            }

            $mulai = (string) $this->input('tanggal_mulai', Tanggal::format($proyek->tanggal_mulai) ?? '');
            $selesai = (string) $this->input('tanggal_selesai', Tanggal::format($proyek->tanggal_selesai) ?? '');

            if ($mulai !== '' && $selesai !== '' && $selesai < $mulai) {
                $v->errors()->add('tanggal_selesai', 'Tanggal selesai harus sama atau setelah tanggal mulai.');

                return;
            }

            $range = $proyek->termin()
                ->selectRaw('MIN(tenggat_waktu) AS awal, MAX(tenggat_waktu) AS akhir')
                ->first();

            if ($range !== null && $range->awal !== null) {
                $awal = substr((string) $range->awal, 0, 10);
                $akhir = substr((string) $range->akhir, 0, 10);

                if ($mulai > $awal) {
                    $v->errors()->add(
                        'tanggal_mulai',
                        "Tanggal mulai tidak boleh melewati tenggat termin pertama ({$awal})."
                    );
                }
                if ($selesai < $akhir) {
                    $v->errors()->add(
                        'tanggal_selesai',
                        "Tanggal selesai tidak boleh lebih cepat dari tenggat termin terakhir ({$akhir})."
                    );
                }
            }
        });
    }
}
