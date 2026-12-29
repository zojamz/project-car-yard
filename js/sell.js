(function () {
    'use strict';

    var form = document.getElementById('sellForm');
    if (!form) return;

    var priceInput = document.getElementById('sellerPrice');
    var photosInput = document.getElementById('photos');
    var photoPreview = document.getElementById('photoPreview');
    var photoCount = document.getElementById('photoCount');
    var status = document.getElementById('sellStatus');
    var submitButton = document.getElementById('sellSubmit');
    var objectUrls = [];
    var allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    function formatKes(value) {
        return 'KES ' + Math.round(Number(value) || 0).toLocaleString('en-KE');
    }

    function calculatePrice(value) {
        var sellerPrice = Math.max(0, Math.round(Number(value) || 0));
        var commission = Math.round(sellerPrice * 0.05);
        return { sellerPrice: sellerPrice, commission: commission, listingPrice: sellerPrice + commission };
    }

    function renderPrice() {
        var amounts = calculatePrice(priceInput.value);
        document.getElementById('sellerPriceOutput').textContent = formatKes(amounts.sellerPrice);
        document.getElementById('commissionOutput').textContent = formatKes(amounts.commission);
        document.getElementById('listingPriceOutput').textContent = formatKes(amounts.listingPrice);
    }

    function clearPreviews() {
        objectUrls.forEach(function (url) { URL.revokeObjectURL(url); });
        objectUrls = [];
        photoPreview.replaceChildren();
    }

    function showStatus(message, kind) {
        status.hidden = !message;
        status.dataset.state = kind || '';
        status.textContent = message;
    }

    function selectedFiles() {
        return Array.prototype.slice.call(photosInput.files || []);
    }

    function validatePhotos(files) {
        if (!files.length) return 'Choose at least one photo of your car.';
        if (files.length > 8) return 'Choose no more than 8 photos.';
        for (var i = 0; i < files.length; i += 1) {
            if (allowedTypes.indexOf(files[i].type) === -1) return 'Use JPG, PNG, or WebP photos.';
            if (files[i].size > 10 * 1024 * 1024) return 'Each photo must be 10 MB or smaller.';
        }
        return '';
    }

    function renderPhotos() {
        clearPreviews();
        var files = selectedFiles();
        var problem = validatePhotos(files);
        photoCount.textContent = files.length ? files.length + ' of 8 photos selected' : 'No photos selected';
        photosInput.setCustomValidity(problem);
        if (problem && files.length) showStatus(problem, 'error');
        else if (!form.dataset.submitting) showStatus('', '');

        files.forEach(function (file) {
            var url = URL.createObjectURL(file);
            objectUrls.push(url);
            var frame = document.createElement('div');
            frame.className = 'photo-thumb';
            var image = document.createElement('img');
            image.src = url;
            image.alt = file.name;
            var name = document.createElement('span');
            name.textContent = file.name;
            frame.appendChild(image);
            frame.appendChild(name);
            photoPreview.appendChild(frame);
        });
    }

    function uploadPhoto(file, submissionId, index) {
        var extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp';
        var path = 'car-listings/' + submissionId + '-' + (index + 1) + '.' + extension;
        return fetch('/storage/v1/object/logbook-uploads/' + path, {
            method: 'POST',
            headers: { 'Content-Type': file.type },
            body: file
        }).then(function (response) {
            return response.json().catch(function () { return {}; }).then(function (data) {
                if (!response.ok) throw new Error(data.error || 'Photo upload failed.');
                return data.path;
            });
        });
    }

    function readField(name) {
        var input = form.elements.namedItem(name);
        return input ? String(input.value || '').trim() : '';
    }

    function makeSubmissionId() {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
        return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    }

    priceInput.addEventListener('input', renderPrice);
    photosInput.addEventListener('change', renderPhotos);
    renderPrice();

    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        var files = selectedFiles();
        var photoProblem = validatePhotos(files);
        photosInput.setCustomValidity(photoProblem);
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }
        if (photoProblem) {
            showStatus(photoProblem, 'error');
            return;
        }

        var make = readField('make');
        var model = readField('model');
        var sellerPrice = Number(readField('sellerPrice'));
        var submissionId = makeSubmissionId();
        form.dataset.submitting = 'true';
        submitButton.disabled = true;
        showStatus('Preparing your photos…', '');

        try {
            var imagePaths = [];
            for (var i = 0; i < files.length; i += 1) {
                showStatus('Uploading photo ' + (i + 1) + ' of ' + files.length + '…', '');
                imagePaths.push(await uploadPhoto(files[i], submissionId, i));
            }

            showStatus('Sending your listing to the yard team…', '');
            var response = await fetch('/api/requests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'car-listing',
                    customerName: readField('customerName'),
                    phone: readField('phone'),
                    email: readField('email'),
                    notes: readField('description'),
                    vehicle: {
                        label: readField('year') + ' ' + make + ' ' + model,
                        make: make,
                        model: model,
                        year: Number(readField('year'))
                    },
                    customization: {
                        sellerPrice: sellerPrice,
                        mileage: Number(readField('mileage')),
                        condition: readField('condition'),
                        bodyType: readField('bodyType'),
                        fuel: readField('fuel'),
                        transmission: readField('transmission'),
                        location: readField('location'),
                        imagePaths: imagePaths
                    },
                    attachmentPath: imagePaths[0]
                })
            });
            var data = await response.json().catch(function () { return {}; });
            if (!response.ok) throw new Error(data.error || 'Your listing could not be submitted. Try again.');

            var listingPrice = data.request && data.request.total;
            showStatus('Listing request ' + data.request.id + ' sent. The yard team will review it before it appears in the showroom. Asking price with 5% commission: ' + formatKes(listingPrice) + '.', 'success');
            form.reset();
            renderPrice();
            renderPhotos();
        } catch (error) {
            showStatus(error.message || 'Your listing could not be submitted. Try again.', 'error');
        } finally {
            delete form.dataset.submitting;
            submitButton.disabled = false;
        }
    });
})();
