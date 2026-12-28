# Profundidade relativa no Obtura

Na Darkroom, selecione uma captura JPEG ou PNG e importe um mapa PNG monocromático de 8 ou 16 bits, sem transparência. O mapa precisa reproduzir a orientação, o enquadramento e a proporção da foto. Use o plano de foco para escolher a região que deve ficar nítida e ajuste a faixa nítida e o raio máximo. Se o mapa representar as áreas próximas em branco, inverta a polaridade no painel.

A Darkroom renderiza um PNG separado de até 1600 pixels no lado maior, usando a foto primária. O mapa e a prévia ficam apenas durante o processamento e a comparação. No modo demonstração, a cena da Liberdade oferece um mapa calculado previamente pelo Depth Anything V2 Small.

## Estimar um mapa no próprio computador

A partir da raiz do repositório Obtura, gere um arquivo novo com [uv](https://docs.astral.sh/uv/). O primeiro comando permite baixar o modelo público. A inferência recebe a foto diretamente do disco.

```sh
uv run --script server/tools/depth_map.py foto.jpg mapa.png --download-model
uv run --script server/tools/depth_map.py outra-foto.jpg outro-mapa.png
```

O utilitário usa [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf) sob Apache-2.0, em CPU. Ele grava o mapa alinhado à orientação EXIF e normaliza cada foto em uma escala relativa de preto (próximo) a branco (distante). Os valores descrevem a ordem dos planos dentro de uma foto. O mesmo valor em duas fotos pode representar distâncias diferentes.

Para avaliar o resultado no Galaxy S24, compare fotos de referência em cada lente com alvos a distâncias conhecidas. Cabelos, grades, vidro, reflexos, movimento e pouca luz merecem cenas próprias. A calibração métrica por lente precisa dessas medições e de uma validação independente das cenas de calibração.
