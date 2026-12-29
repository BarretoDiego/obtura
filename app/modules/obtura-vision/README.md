# Retrato local

Abra no Lab RAW uma foto real do Rolo e toque em **Melhorar retrato**. O modelo segmenta a pessoa em CPU no Android, sem rede. O ajuste abre sombras onde há confiança de que a imagem contém uma pessoa, com transição suave na borda da máscara. Você pode comparar a prévia com o original e salvar uma cópia JPEG de até 2048 pixels no lado maior em **Pictures/Obtura**. O original fica no Rolo. O modelo é voltado a retratos e pode recusar fotos em que a pessoa aparece muito pequena ou pouco visível.

O módulo embute o modelo **MediaPipe Selfie Segmenter Square**, publicado sob Apache-2.0, e usa MediaPipe Tasks Vision 0.10.35. O único tensor previsto contém a confiança da classe `selfie`. Ele corresponde à presença da pessoa em cada pixel. [Modelo e licença](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Square/tree/051d3732aad8fd018433520029e00ade7463aaea)

O arquivo de pesos é `android/src/main/assets/selfie_segmenter.tflite` da revisão `051d3732aad8fd018433520029e00ade7463aaea`. SHA-256 `191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b`.

Após o prebuild Android, a suíte `:obtura-vision:testDebugUnitTest` verifica aplicação da máscara, transição e preservação das altas luzes.
