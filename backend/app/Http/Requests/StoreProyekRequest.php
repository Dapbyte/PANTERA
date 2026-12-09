<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreProyekRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Validasi pembuatan proyek non-finansial oleh ProjectManager.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'kode_proyek' => ['nullable', 'string', 'max:50', 'unique:proyek,kode_proyek'],
            'nama_proyek' => ['required', 'string', 'max:255'],
            'dinas_pemberi_kerja' => ['required', 'string', 'max:255'],
            'lokasi' => ['required', 'string', 'max:255'],
            'deskripsi' => ['nullable', 'string', 'max:2000'],
            'tanggal_mulai' => ['required', 'date'],
            'tanggal_selesai' => ['required', 'date', 'after_or_equal:tanggal_mulai'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'kode_proyek.unique' => 'Kode proyek sudah digunakan.',
            'nama_proyek.required' => 'Nama proyek wajib diisi.',
            'dinas_pemberi_kerja.required' => 'Dinas pemberi kerja wajib diisi.',
            'lokasi.required' => 'Lokasi proyek wajib diisi.',
            'tanggal_mulai.required' => 'Tanggal mulai proyek wajib diisi.',
            'tanggal_selesai.required' => 'Tanggal selesai proyek wajib diisi.',
            'tanggal_selesai.after_or_equal' => 'Tanggal selesai harus sama atau setelah tanggal mulai.',
        ];
    }
}
