import io
import torch

from PIL import Image, ImageOps
from torchvision import transforms
from transformers import AutoModelForImageSegmentation


class BackgroundRemover:

    def __init__(
        self,
        model_path: str,
        device: str = "cuda"
    ):
        """
        Load BiRefNet from persistent storage and prepare
        it for inference.

        This constructor should only run during container
        initialization, not for every incoming request.
        """

        self.device = torch.device(device)

        # FP16 reduces GPU memory consumption compared to FP32.
        # Keep FP32 available if we want to test locally on CPU.
        self.dtype = (
            torch.float16
            if self.device.type == "cuda"
            else torch.float32
        )

        print(f"Loading BiRefNet from {model_path}")

        # Load the architecture and pretrained weights
        # directly from the mounted Modal Volume.
        #
        # local_files_only prevents Hugging Face model downloads
        # during container initialization.
        self.model = AutoModelForImageSegmentation.from_pretrained(
            model_path,
            trust_remote_code=True,
            local_files_only=True,
            use_safetensors=True
        )

        # Move the model to the selected device and precision.
        self.model = self.model.to(
            device=self.device,
            dtype=self.dtype
        )

        # Disable training-specific behaviour such as dropout.
        self.model.eval()

        # Match the preprocessing used by the official
        # BiRefNet inference implementation.
        self.transform = transforms.Compose([
            transforms.Resize((1024, 1024)),
            transforms.ToTensor(),
            transforms.Normalize(
                mean=[0.485, 0.456, 0.406],
                std=[0.229, 0.224, 0.225]
            )
        ])

        print("BiRefNet is ready for inference")


    @torch.inference_mode()
    def remove_background(
        self,
        image_bytes: bytes
    ) -> bytes:
        """
        Accept raw image bytes and return a transparent PNG.

        The output keeps the original image dimensions.
        No temporary image files are required.
        """

        # Decode the uploaded image from memory.
        with Image.open(io.BytesIO(image_bytes)) as source:

            # Correct orientation for images captured
            # using mobile phone cameras.
            image = ImageOps.exif_transpose(source)

            # BiRefNet expects a three-channel RGB input.
            image = image.convert("RGB")

        original_size = image.size

        # Resize, normalize and convert the image into a tensor.
        inputs = self.transform(image)

        # Add the batch dimension:
        # (3, 1024, 1024) -> (1, 3, 1024, 1024)
        inputs = inputs.unsqueeze(0)

        # Input and model must use the same device and precision.
        inputs = inputs.to(
            device=self.device,
            dtype=self.dtype
        )

        # BiRefNet produces multiple segmentation outputs.
        # The final output contains the foreground prediction.
        prediction = self.model(inputs)[-1]

        # Convert logits into foreground probabilities
        # between zero and one.
        prediction = prediction.float().sigmoid().cpu()

        # Remove the batch and channel dimensions.
        prediction = prediction[0].squeeze()

        # Convert the prediction into a grayscale image.
        mask = transforms.ToPILImage()(prediction)

        # Restore the mask to the original image dimensions.
        mask = mask.resize(
            original_size,
            Image.Resampling.BILINEAR
        )

        # Use the segmentation mask as the alpha channel.
        # The original RGB values remain unchanged.
        image.putalpha(mask)

        # Encode the RGBA image as PNG directly in memory.
        output = io.BytesIO()
        image.save(output, format="PNG")

        # Return the actual PNG bytes to the caller.
        return output.getvalue()